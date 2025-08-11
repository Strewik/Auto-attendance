import * as XLSX from 'xlsx'
import Papa from 'papaparse'

export const readExcelFile = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 })
        
        // Process the data to extract student information
        const students = processStudentData(jsonData)
        resolve(students)
      } catch (error) {
        reject(error)
      }
    }
    
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsArrayBuffer(file)
  })
}

export const readCSVFile = (file) => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      skipEmptyLines: 'greedy', // Skip lines with only whitespace
      dynamicTyping: false, // Keep all values as strings
      complete: (results) => {
        if (results.errors.length > 0) {
          // Filter out "too few fields" errors since we want to handle variable field counts
          const criticalErrors = results.errors.filter(error => 
            !error.message.includes('Too few fields') && 
            !error.message.includes('too few fields')
          )
          
          if (criticalErrors.length > 0) {
            reject(new Error('Error parsing CSV: ' + criticalErrors[0].message))
            return
          }
        }
        
        // Process the data to preserve original name fields for attendance matching
        const processedData = results.data.map(row => {
          // Handle different CSV formats
          const processedRow = { ...row }
          
          // Look for the original name field (like "Name (original name)" or "﻿Name (original name)")
          const originalNameField = Object.keys(row).find(key => {
            const normalizedKey = key.toLowerCase().replace(/[^a-z]/g, '')
            return normalizedKey.includes('name') && 
                   (normalizedKey.includes('original') || 
                    !normalizedKey.includes('first') && 
                    !normalizedKey.includes('last'))
          })
          
          // Preserve the original name field for attendance matching
          if (originalNameField && row[originalNameField]) {
            processedRow.originalName = row[originalNameField].trim()
            
            // Also split into firstName/lastName for backwards compatibility
            const fullName = row[originalNameField].trim()
            const nameParts = fullName.split(' ').filter(part => part.length > 0)
            
            if (nameParts.length >= 2) {
              processedRow.firstName = nameParts[0]
              processedRow.lastName = nameParts.slice(1).join(' ')
            } else if (nameParts.length === 1) {
              processedRow.firstName = nameParts[0]
              processedRow.lastName = ''
            }
          }
          
          // Handle separate first/last name fields if no original name field
          if (!processedRow.originalName) {
            const firstNameField = Object.keys(row).find(key => 
              key.toLowerCase().includes('first')
            )
            const lastNameField = Object.keys(row).find(key => 
              key.toLowerCase().includes('last')
            )
            
            if (firstNameField) processedRow.firstName = row[firstNameField] || ''
            if (lastNameField) processedRow.lastName = row[lastNameField] || ''
            
            // Create originalName from first+last if available
            if (processedRow.firstName || processedRow.lastName) {
              processedRow.originalName = `${processedRow.firstName || ''} ${processedRow.lastName || ''}`.trim()
            }
          }
          
          return processedRow
        }).filter(row => 
          // Filter out rows that don't have any name information
          row.originalName || row.firstName || row.lastName || 
          Object.keys(row).some(key => 
            key.toLowerCase().includes('name') && row[key] && row[key].trim()
          )
        )
        
        resolve(processedData)
      },
      error: (error) => {
        reject(error)
      }
    })
  })
}

const processStudentData = (rawData) => {
  if (!rawData || rawData.length < 2) {
    throw new Error('Invalid Excel data format')
  }

  const headers = rawData[0].map(header => header?.toString().toLowerCase().trim())
  const rows = rawData.slice(1)

  // Find column indices
  const firstNameIndex = findColumnIndex(headers, ['first name', 'firstname', 'first_name'])
  const lastNameIndex = findColumnIndex(headers, ['last name', 'lastname', 'last_name'])
  const emailIndex = findColumnIndex(headers, ['email', 'email address', 'e-mail'])
  const phoneIndex = findColumnIndex(headers, ['phone', 'phone number', 'telephone', 'mobile'])

  if (firstNameIndex === -1 || lastNameIndex === -1) {
    throw new Error('Required columns (First Name, Last Name) not found in Excel file')
  }

  const students = []
  
  rows.forEach((row, index) => {
    if (!row || row.length === 0) return
    
    const firstName = row[firstNameIndex]?.toString().trim()
    const lastName = row[lastNameIndex]?.toString().trim()
    
    if (firstName && lastName) {
      students.push({
        id: `student_${index + 1}`,
        firstName,
        lastName,
        email: row[emailIndex]?.toString().trim() || '',
        phoneNumber: row[phoneIndex]?.toString().trim() || ''
      })
    }
  })

  return students
}

const findColumnIndex = (headers, possibleNames) => {
  for (const name of possibleNames) {
    const index = headers.findIndex(header => header === name)
    if (index !== -1) return index
  }
  return -1
}

export const exportToExcel = (sheetName, students, attendanceData) => {
  const dates = Object.keys(attendanceData).sort()
  
  // Create headers
  const headers = ['First Name', 'Last Name', 'Email', 'Phone Number', ...dates]
  
  // Create data rows
  const rows = students.map(student => {
    const row = [
      student.firstName,
      student.lastName,
      student.email,
      student.phoneNumber
    ]
    
    // Add attendance data for each date
    dates.forEach(date => {
      const dayData = attendanceData[date]
      if (dayData?.type === 'special') {
        row.push('') // Empty for special days
      } else if (dayData?.type === 'regular') {
        row.push(dayData.data[student.id] || 0)
      } else {
        row.push('')
      }
    })
    
    return row
  })
  
  // Create worksheet
  const wsData = [headers, ...rows]
  const ws = XLSX.utils.aoa_to_sheet(wsData)
  
  // Apply styling for special days
  dates.forEach((date, dateIndex) => {
    const colIndex = dateIndex + 4 // Offset by student info columns
    const dayData = attendanceData[date]
    
    if (dayData?.type === 'special') {
      // Apply pink background for special days
      for (let rowIndex = 1; rowIndex <= students.length; rowIndex++) {
        const cellRef = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
        if (!ws[cellRef]) ws[cellRef] = { v: '', t: 's' }
        ws[cellRef].s = {
          fill: {
            fgColor: { rgb: 'FCE7F3' }
          }
        }
      }
    }
  })
  
  // Create workbook and save
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  
  XLSX.writeFile(wb, `${sheetName}_attendance.xlsx`)
}

export const validateStudentData = (students) => {
  const errors = []
  
  if (!students || students.length === 0) {
    errors.push('No student data found')
    return errors
  }
  
  students.forEach((student, index) => {
    if (!student.firstName) {
      errors.push(`Row ${index + 1}: First Name is required`)
    }
    if (!student.lastName) {
      errors.push(`Row ${index + 1}: Last Name is required`)
    }
    if (student.email && !isValidEmail(student.email)) {
      errors.push(`Row ${index + 1}: Invalid email format`)
    }
  })
  
  return errors
}

const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}
