import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '@/lib/api'

const useAttendanceStore = create(
  persist(
    (set, get) => ({
      // State
      attendanceSheets: {},
      currentSheet: null,
      students: [],
      attendanceData: {},
      
      // Actions
      createAttendanceSheet: async (sheetName, studentList) => {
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
        // Persist to backend first
        await api.createSheet(sheetName, cleaned)
        // Then update local state
        set((state) => ({
          attendanceSheets: {
            ...state.attendanceSheets,
            [sheetName]: {
              name: sheetName,
              students: studentList,
              attendanceData: {},
              createdAt: new Date().toISOString(),
              lastModified: new Date().toISOString()
            }
          }
        }))
      },

      setCurrentSheet: async (sheetName) => {
        // Try to fetch from backend to hydrate full data
        try {
          const remote = await api.getSheet(sheetName)
          set({
            currentSheet: sheetName,
            students: remote.students || [],
            attendanceData: remote.attendanceData || {},
          })
          // Cache locally for Dashboard list etc.
          set((state) => ({
            attendanceSheets: {
              ...state.attendanceSheets,
              [sheetName]: {
                name: sheetName,
                students: remote.students || [],
                attendanceData: remote.attendanceData || {},
                createdAt: remote.createdAt || new Date().toISOString(),
                lastModified: remote.lastModified || new Date().toISOString(),
              }
            }
          }))
          return
        } catch (e) {
          // Fallback to local state if not yet in backend
        }
        const sheet = get().attendanceSheets[sheetName]
        if (sheet) {
          set({
            currentSheet: sheetName,
            students: sheet.students,
            attendanceData: sheet.attendanceData
          })
        }
      },

      updateAttendance: async (date, studentId, status) => {
        const { currentSheet } = get()
        if (currentSheet) {
          try { await api.patchStudent(currentSheet, date, studentId, status) } catch {}
        }
        set((state) => {
          const prev = state.attendanceData[date] || { type: 'regular', data: {} }
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              ...prev,
              data: { ...(prev.data || {}), [studentId]: status }
            }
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

      markSpecialDay: async (date, type) => {
        const { currentSheet } = get()
        if (currentSheet) {
          try { await api.setSpecialDay(currentSheet, date, type) } catch {}
        }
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

      processCSVAttendance: async (date, csvData) => {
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

        // Persist bulk attendance for the date
        const { currentSheet } = get()
        if (currentSheet) {
          try { await api.putDayAttendance(currentSheet, date, attendanceForDate) } catch {}
        }
        // Update attendance for the date
        set((state) => {
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              type: 'regular',
              data: attendanceForDate
            }
          }

          const newState = {
            ...state,
            attendanceData: updatedAttendanceData
          }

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

        // Return counts so callers can show immediate feedback without reloading
        const presentCount = Object.values(attendanceForDate).filter(status => status === 1).length
        const absentCount = Object.values(attendanceForDate).filter(status => status === 0).length
        return { presentCount, absentCount, updatedAttendanceForDate: attendanceForDate }
      },

      deleteSheet: async (sheetName) => {
        try { await api.deleteSheet(sheetName) } catch {}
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
    }),
    {
      name: 'attendance-storage',
      partialize: (state) => ({
        attendanceSheets: state.attendanceSheets,
        currentSheet: state.currentSheet
      })
    }
  )
)

export default useAttendanceStore
