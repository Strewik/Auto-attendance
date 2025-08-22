import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const useAttendanceStore = create(
  persist(
    (set, get) => ({
      // State
      attendanceSheets: {},
      currentSheet: null,
      students: [],
      attendanceData: {},
      
      // Actions
      createAttendanceSheet: (sheetName, studentList) => {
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

      setCurrentSheet: (sheetName) => {
        const sheet = get().attendanceSheets[sheetName]
        if (sheet) {
          set({
            currentSheet: sheetName,
            students: sheet.students,
            attendanceData: sheet.attendanceData
          })
        }
      },

      updateAttendance: (date, studentId, status) => {
        set((state) => {
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              ...state.attendanceData[date],
              [studentId]: status
            }
          }
          
          // Update current state
          const newState = {
            ...state,
            attendanceData: updatedAttendanceData
          }

          // Update the stored sheet data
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

      markSpecialDay: (date, type) => {
        set((state) => {
          const updatedAttendanceData = {
            ...state.attendanceData,
            [date]: {
              type: 'special',
              specialType: type, // 'no-class' or 'holiday'
              data: {}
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
      },

      processCSVAttendance: (date, csvData) => {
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
      },

      deleteSheet: (sheetName) => {
        set((state) => {
          const { [sheetName]: deleted, ...remainingSheets } = state.attendanceSheets
          const newState = {
            ...state,
            attendanceSheets: remainingSheets
          }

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
