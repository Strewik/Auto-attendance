import { create } from 'zustand'
import { api } from '@/lib/api'

const useAttendanceStore = create((set, get) => ({
      // State
      attendanceSheets: {},
      currentSheet: null,
      students: [],
      attendanceData: {},
      attendanceByModule: {},
      
      // Actions
      createAttendanceSheet: async (sheetName, studentList, modules = []) => {
        // Sanitize students to remove empty optional fields that can fail validation
        const cleaned = (studentList || []).map(s => ({
          id: s.id,
          firstName: s.firstName,
          lastName: s.lastName,
          ...(s.email && s.email.toString().trim() !== '' ? { email: s.email.toString().trim() } : {}),
          ...(s.phoneNumber && s.phoneNumber.toString().trim() !== '' ? { phoneNumber: s.phoneNumber.toString().trim() } : {}),
        }))
        // Log payload being sent to backend for debugging
        try { console.log('[createAttendanceSheet] payload:', JSON.stringify({ name: sheetName, students: cleaned }, null, 2)) } catch {}
        // Persist to backend first (modules are FE-only, so not sent)
        await api.createSheet(sheetName, cleaned, modules)
        // Then update local state incl. modules and date-to-module map
        set((state) => ({
          attendanceSheets: {
            ...state.attendanceSheets,
            [sheetName]: {
              name: sheetName,
              students: studentList,
              attendanceData: {},
              attendanceByModule: {},
              modules: modules.map(m => ({ id: m.id, name: m.name, dayCount: Math.max(0, Number(m.dayCount) || 0) })),
              createdAt: new Date().toISOString(),
              lastModified: new Date().toISOString()
            }
          }
        }))
      },

      // Hydrate all sheets from the backend (DB) and replace local cache
      loadAllSheetsFromServer: async () => {
        const groups = await api.listGroups(200)
        const mapping = {}
        // Fetch details in parallel for speed
        const results = await Promise.all(
          (groups || []).map(async (g) => {
            try {
              const detail = await api.getSheet(g.name)
              return { name: g.name, detail }
            } catch (e) {
              // If a sheet has no details yet, represent minimal info
              return { name: g.name, detail: { name: g.name, students: [], attendanceData: {}, attendanceByModule: {}, modules: g.modules || [], createdAt: g.createdAt, lastModified: g.updatedAt } }
            }
          })
        )
        for (const r of results) {
          mapping[r.name] = {
            name: r.detail.name,
            students: r.detail.students || [],
            attendanceData: r.detail.attendanceData || {},
            attendanceByModule: r.detail.attendanceByModule || {},
            modules: r.detail.modules || [],
            createdAt: r.detail.createdAt || new Date().toISOString(),
            lastModified: r.detail.lastModified || new Date().toISOString(),
          }
        }
        set({ attendanceSheets: mapping })
      },

      setCurrentSheet: async (sheetName) => {
        const remote = await api.getSheet(sheetName)
        set((state) => {
          const prev = state.attendanceSheets[sheetName] || {}
          const modules = (remote.modules && Array.isArray(remote.modules)) ? remote.modules : (prev.modules || [])
          const attendanceByModule = (remote.attendanceByModule && typeof remote.attendanceByModule === 'object') ? remote.attendanceByModule : (prev.attendanceByModule || {})
          return {
            currentSheet: sheetName,
            students: remote.students || [],
            attendanceData: remote.attendanceData || {},
            attendanceByModule,
            attendanceSheets: {
              ...state.attendanceSheets,
              [sheetName]: {
                name: sheetName,
                students: remote.students || [],
                attendanceData: remote.attendanceData || {},
                attendanceByModule,
                modules,
                createdAt: remote.createdAt || new Date().toISOString(),
                lastModified: remote.lastModified || new Date().toISOString(),
              }
            }
          }
        })
      },

      addModuleToCurrentSheet: (module) => {
        set((state) => {
          if (!state.currentSheet) return state
          const sheet = state.attendanceSheets[state.currentSheet] || {}
          const modules = [...(sheet.modules || []), { id: module.id, name: module.name, dayCount: Math.max(0, Number(module.dayCount) || 0) }]
          const updatedSheet = { ...sheet, modules, lastModified: new Date().toISOString() }
          return {
            ...state,
            attendanceSheets: {
              ...state.attendanceSheets,
              [state.currentSheet]: updatedSheet,
            }
          }
        })
      },

      updateModulesForCurrentSheet: async (modules) => {
        const { currentSheet } = get()
        if (!currentSheet) return
        // Persist first; only update local state on success
        await api.updateModules(currentSheet, modules)
        set((state) => {
          if (!state.currentSheet) return state
          const sheet = state.attendanceSheets[state.currentSheet] || {}
          const normalized = (modules || []).map(m => ({ id: m.id, name: m.name, dayCount: Math.max(0, Number(m.dayCount) || 0) }))
          return {
            ...state,
            attendanceSheets: {
              ...state.attendanceSheets,
              [state.currentSheet]: { ...sheet, modules: normalized, lastModified: new Date().toISOString() }
            }
          }
        })
      },

      updateAttendance: async (date, studentId, status, moduleId) => {
        const { currentSheet } = get()
        if (!currentSheet) return
        // Persist first; only update local state on success
        await api.patchStudent(currentSheet, date, studentId, status, moduleId)
        set((state) => {
          const prev = state.attendanceData[date] || { type: 'regular', data: {} }
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              ...prev,
              data: { ...(prev.data || {}), [studentId]: status }
            }
          }

          // If a moduleId is provided, map this date to that module (date is added when attendance is recorded)
          // Update per-module store and aggregated per-day view
          const byMod = { ...(state.attendanceByModule || {}) }
          if (moduleId) {
            const modMap = byMod[moduleId] || {}
            const dayMap = (modMap[date]?.data) || {}
            byMod[moduleId] = {
              ...(modMap || {}),
              [date]: { type: 'regular', data: { ...dayMap, [studentId]: status } }
            }
          }

          // Recompute aggregated day view for just this date: present if present in any module
          const aggCombined = {}
          Object.values(byMod).forEach(modMap => {
            const rec = modMap[date]
            if (rec?.type === 'regular') {
              Object.entries(rec.data || {}).forEach(([sid, st]) => {
                if (st === 1) aggCombined[sid] = 1
                else if (aggCombined[sid] !== 1) aggCombined[sid] = 0
              })
            }
          })
          const newAttendanceData = { ...updatedAttendanceData, [date]: { type: 'regular', data: aggCombined } }

          let updatedAttendanceSheets = state.attendanceSheets
          if (state.currentSheet) {
            const sheet = state.attendanceSheets[state.currentSheet] || {}
            updatedAttendanceSheets = {
              ...state.attendanceSheets,
              [state.currentSheet]: {
                ...sheet,
                attendanceData: newAttendanceData,
                attendanceByModule: byMod,
                lastModified: new Date().toISOString()
              }
            }
          }

          return { ...state, attendanceData: newAttendanceData, attendanceByModule: byMod, attendanceSheets: updatedAttendanceSheets }
        })
      },

      markSpecialDay: async (date, type, moduleId) => {
        const { currentSheet } = get()
        if (!currentSheet) return
        // Persist first; only update local state on success
        await api.setSpecialDay(currentSheet, date, type, moduleId)
        set((state) => {
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: { type: 'special', specialType: type, data: {} }
          }
          const newState = { ...state, attendanceData: updatedAttendanceData }
          if (state.currentSheet) {
            newState.attendanceSheets = {
              ...state.attendanceSheets,
              [state.currentSheet]: {
                ...state.attendanceSheets[state.currentSheet],
                attendanceData: updatedAttendanceData,
                lastModified: new Date().toISOString()
              }
            }
          }
          return newState
        })
      },

      clearAttendanceForDate: async (date, moduleId) => {
        const { currentSheet } = get()
        if (!currentSheet) return
        // Persist first; only update local state on success
        await api.clearDay(currentSheet, date, moduleId)
        set((state) => {
          const byMod = { ...(state.attendanceByModule || {}) }

          if (moduleId) {
            if (byMod[moduleId]) {
              const modMap = { ...(byMod[moduleId] || {}) }
              delete modMap[date]
              if (Object.keys(modMap).length === 0) delete byMod[moduleId]
              else byMod[moduleId] = modMap
            }
          } else {
            Object.keys(byMod).forEach(k => {
              if (byMod[k]?.[date]) {
                const modMap = { ...(byMod[k] || {}) }
                delete modMap[date]
                if (Object.keys(modMap).length === 0) delete byMod[k]
                else byMod[k] = modMap
              }
            })
          }

          // Recompute aggregated day view for this date unless special
          let updatedAttendanceData = { ...(state.attendanceData || {}) }
          if (updatedAttendanceData[date]?.type !== 'special') {
            const aggCombined = {}
            Object.values(byMod).forEach(modMap => {
              const rec = (modMap || {})[date]
              if (rec?.type === 'regular') {
                Object.entries(rec.data || {}).forEach(([sid, st]) => {
                  if (st === 1) aggCombined[sid] = 1
                  else if (aggCombined[sid] !== 1) aggCombined[sid] = 0
                })
              }
            })
            if (Object.keys(aggCombined).length === 0) {
              delete updatedAttendanceData[date]
            } else {
              updatedAttendanceData[date] = { type: 'regular', data: aggCombined }
            }
          }

          let updatedAttendanceSheets = state.attendanceSheets
          if (state.currentSheet) {
            const sheet = state.attendanceSheets[state.currentSheet] || {}
            updatedAttendanceSheets = {
              ...state.attendanceSheets,
              [state.currentSheet]: {
                ...sheet,
                attendanceData: updatedAttendanceData,
                attendanceByModule: byMod,
                lastModified: new Date().toISOString()
              }
            }
          }

          return { ...state, attendanceData: updatedAttendanceData, attendanceByModule: byMod, attendanceSheets: updatedAttendanceSheets }
        })
      },

      processCSVAttendance: async (date, csvData, moduleId) => {
        console.log(`Processing CSV attendance for date: ${date}`)
        console.log(`CSV data contains ${csvData.length} records`)
        
        const { students } = get()
        const attendanceForDate = {}
        let matchedCount = 0
        let totalProcessed = 0

        // Initialize all students as absent
        students.forEach(student => {
          attendanceForDate[student.id] = 0
        })

        // Mark present students based on CSV data
        csvData.forEach(csvRecord => {
          totalProcessed++
          
          // Get the original name from CSV - prioritize the originalName field processed by fileUtils
          let csvOriginalName = csvRecord.originalName || ''
          
          // Fallback: look for other name fields if originalName is not available
          if (!csvOriginalName) {
            const nameFields = Object.keys(csvRecord).filter(key => 
              key.toLowerCase().includes('name') && 
              !key.toLowerCase().includes('first') && 
              !key.toLowerCase().includes('last')
            )
            
            if (nameFields.length > 0) {
              csvOriginalName = csvRecord[nameFields[0]] || ''
            } else if (csvRecord.firstName || csvRecord.lastName) {
              // Final fallback to constructed name if firstName/lastName are available
              csvOriginalName = `${csvRecord.firstName || ''} ${csvRecord.lastName || ''}`.trim()
            }
          }
          
          if (!csvOriginalName) {
            console.log(`No name found for record ${totalProcessed}:`, csvRecord)
            return
          }
          
          // Find matching student by comparing class first+last name against CSV original name
          const matchedStudent = students.find(student => {
            const classFullName = `${student.firstName} ${student.lastName}`.trim()
            const isMatch = get().fuzzyMatchName(classFullName, csvOriginalName)
            if (isMatch) {
              console.log(`Matched: "${csvOriginalName}" -> "${classFullName}"`)
            }
            return isMatch
          })
          
          if (matchedStudent) {
            attendanceForDate[matchedStudent.id] = 1
            matchedCount++
          } else {
            console.log(`No match found for: "${csvOriginalName}"`)
          }
        })
        
        console.log(`Attendance processing complete for ${date}:`)
        console.log(`- Total CSV records processed: ${totalProcessed}`)
        console.log(`- Students matched: ${matchedCount}`)
        console.log(`- Students marked present: ${Object.values(attendanceForDate).filter(status => status === 1).length}`)
        console.log(`- Students marked absent: ${Object.values(attendanceForDate).filter(status => status === 0).length}`)

        // Persist bulk attendance for the date (required to ensure DB is the source of truth)
        const { currentSheet } = get()
        if (!currentSheet) throw new Error('No active sheet')
        await api.putDayAttendance(currentSheet, date, attendanceForDate, moduleId)

        // Update attendance for the date and map the date to the selected module if provided
        set((state) => {
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              type: 'regular',
              data: attendanceForDate
            }
          }

          // Update per-module store and aggregated per-day view
          const byMod = { ...(state.attendanceByModule || {}) }
          if (moduleId) {
            byMod[moduleId] = {
              ...(byMod[moduleId] || {}),
              [date]: { type: 'regular', data: attendanceForDate }
            }
          }
          // Recompute aggregated day view for just this date
          const aggCombined = {}
          Object.values(byMod).forEach(modMap => {
            const rec = modMap[date]
            if (rec?.type === 'regular') {
              Object.entries(rec.data || {}).forEach(([sid, st]) => {
                if (st === 1) aggCombined[sid] = 1
                else if (aggCombined[sid] !== 1) aggCombined[sid] = 0
              })
            }
          })
          const newAttendanceData = { ...updatedAttendanceData, [date]: { type: 'regular', data: aggCombined } }

          let updatedAttendanceSheets = state.attendanceSheets
          if (state.currentSheet) {
            const sheet = state.attendanceSheets[state.currentSheet] || {}
            updatedAttendanceSheets = {
              ...state.attendanceSheets,
              [state.currentSheet]: {
                ...sheet,
                attendanceData: newAttendanceData,
                attendanceByModule: byMod,
                lastModified: new Date().toISOString()
              }
            }
          }

          return {
            ...state,
            attendanceData: newAttendanceData,
            attendanceByModule: byMod,
            attendanceSheets: updatedAttendanceSheets,
          }
        })

        // Return counts so callers can show immediate feedback without reloading
        const presentCount = Object.values(attendanceForDate).filter(status => status === 1).length
        const absentCount = Object.values(attendanceForDate).filter(status => status === 0).length
        return { presentCount, absentCount, updatedAttendanceForDate: attendanceForDate }
      },

      deleteSheet: async (sheetName) => {
        // Persist first; only update local state on success
        await api.deleteSheet(sheetName)
        set((state) => {
          const { [sheetName]: deleted, ...remainingSheets } = state.attendanceSheets
          const newState = { ...state, attendanceSheets: remainingSheets }
          if (state.currentSheet === sheetName) {
            newState.currentSheet = null
            newState.students = []
            newState.attendanceData = {}
          }
          return newState
        })
      },

      // Enhanced bidirectional name matching (matches Python implementation)
      fuzzyMatchName: (name1, name2) => {
        if (!name1 || !name2) return false
        
        // Extract name components (normalize and split)
        const extractComponents = (name) => {
          const normalized = name.toLowerCase().replace(/[^a-zA-Z ]/g, '').trim()
          return normalized.split(/\s+/).filter(comp => comp.length > 0)
        }
        
        const components1 = new Set(extractComponents(name1))
        const components2 = new Set(extractComponents(name2))
        
        if (components1.size === 0 || components2.size === 0) return false
        
        // Find intersection of components
        const intersection = new Set([...components1].filter(x => components2.has(x)))
        const matchCount = intersection.size
        
        // Enhanced bidirectional matching logic
        const minMatches = 2
        
        // Standard case: 2+ components match
        if (matchCount >= minMatches) {
          console.log(`Standard match: ${matchCount} components (${[...intersection].join(', ')})`) 
          return true
        }
        
        // Bidirectional subset matching
        // Case 1: All components of name1 are in name2 (name1 is subset)
        if (components1.size >= minMatches && [...components1].every(comp => components2.has(comp))) {
          console.log(`Subset match: name1 (${[...components1].join(', ')}) is subset of name2`)
          return true
        }
        
        // Case 2: All components of name2 are in name1 (name2 is subset)  
        if (components2.size >= minMatches && [...components2].every(comp => components1.has(comp))) {
          console.log(`Subset match: name2 (${[...components2].join(', ')}) is subset of name1`)
          return true
        }
        
        return false
      },

      levenshteinDistance: (str1, str2) => {
        const matrix = []
        
        for (let i = 0; i <= str2.length; i++) {
          matrix[i] = [i]
        }
        
        for (let j = 0; j <= str1.length; j++) {
          matrix[0][j] = j
        }
        
        for (let i = 1; i <= str2.length; i++) {
          for (let j = 1; j <= str1.length; j++) {
            if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
              matrix[i][j] = matrix[i - 1][j - 1]
            } else {
              matrix[i][j] = Math.min(
                matrix[i - 1][j - 1] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j] + 1
              )
            }
          }
        }
        
        return matrix[str2.length][str1.length]
      }
    })
)

export default useAttendanceStore
