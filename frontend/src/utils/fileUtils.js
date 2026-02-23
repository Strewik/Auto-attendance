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

export const exportToExcel = (sheetName, students, modules = [], attendanceByModule = {}, attendanceData = {}) => {
  // Helper: format date as dd-MMM
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const fmtDate = (dateStr) => {
    if (!dateStr) return ''
    const d = new Date(`${dateStr}T00:00:00`)
    const dd = String(d.getDate()).padStart(2, '0')
    const mmm = monthNames[d.getMonth()] || ''
    return `${dd}-${mmm}`
  }

  // Excel imposes a hard 31-character limit and disallows certain characters in sheet tab names.
  // Sanitize the in-workbook sheet tab name, but keep the original name for the downloaded filename.
  const sanitizeExcelSheetTabName = (name) => {
    if (typeof name !== 'string') return 'Sheet1'
    // Remove invalid characters : \ / ? * [ ]
    let cleaned = name.replace(/[:\\\/\?\*\[\]]/g, ' ')
    // Trim and collapse spaces
    cleaned = cleaned.trim().replace(/\s{2,}/g, ' ')
    // Excel does not allow names to begin or end with single quote
    cleaned = cleaned.replace(/^'+|'+$/g, '')
    if (cleaned.length === 0) cleaned = 'Sheet1'
    // Enforce 31-character hard limit for tab names
    if (cleaned.length > 31) cleaned = cleaned.slice(0, 31)
    return cleaned
  }

  // Create a safe filename for the downloaded file (avoid OS-invalid characters)
  const sanitizeFilename = (name) => {
    if (typeof name !== 'string') return 'attendance'
    // Replace characters invalid on common filesystems
    return name.replace(/[\\\/:\*\?"<>\|]/g, '_').trim() || 'attendance'
  }

  const tabName = sanitizeExcelSheetTabName(sheetName)
  const fileBase = sanitizeFilename(sheetName)

  // Build modulesForExport similar to the table view
  const moduleKeys = Object.keys(attendanceByModule || {})
  let modulesForExport = []
  if (Array.isArray(modules) && modules.length > 0) {
    modulesForExport = modules
  } else if (moduleKeys.length > 0) {
    // Fallback: synthesize a single General module sized to max dates found
    const maxDates = Math.max(
      0,
      ...moduleKeys.map(k => Object.keys(attendanceByModule[k] || {}).length)
    )
    modulesForExport = [{ id: 'general', name: 'General', dayCount: maxDates }]
  } else {
    modulesForExport = []
  }

  // Build date slots per module (pad to dayCount)
  const datesSlotsByModule = new Map()
  // Gather special dates (day-wide) so they can be injected into module blocks
  const specialDates = Object.keys(attendanceData || {}).filter(d => attendanceData[d]?.type === 'special').sort()

  modulesForExport.forEach(m => {
    const planned = typeof m.dayCount === 'number' ? m.dayCount : 0
    const modDates = Object.keys((attendanceByModule?.[m.id]) || {}).sort()
    const slots = planned
    let ordered = modDates.slice(0, slots)
    for (const d of specialDates) {
      if (ordered.length >= slots) break
      if (!ordered.includes(d)) ordered.push(d)
    }
    ordered = ordered.sort()
    while (ordered.length < slots) ordered.push(null)
    datesSlotsByModule.set(m.id, { slots, dates: ordered })
  })
  // Unassigned block
  const unassigned = attendanceByModule?.['__unassigned__'] || {}
  const unassignedDates = Object.keys(unassigned).sort()
  if (unassignedDates.length > 0) {
    datesSlotsByModule.set('__unassigned__', { slots: unassignedDates.length, dates: unassignedDates })
  }

  // Calculate total date slots (modules: dates + Total col, unassigned: dates only)
  let totalDateSlots = 0
  const moduleTotalColIndices = [] // track Total column indices for styling borders
  let colPtrForBlocks = 4
  modulesForExport.forEach(m => {
    const slots = (datesSlotsByModule.get(m.id)?.slots || 0)
    totalDateSlots += (slots + 1)
    moduleTotalColIndices.push(colPtrForBlocks + slots)
    colPtrForBlocks += (slots + 1)
  })
  if (datesSlotsByModule.has('__unassigned__')) totalDateSlots += datesSlotsByModule.get('__unassigned__').slots

  // Build sheet data rows
  const titleRow = [ 'Class Attendance Sheet' ]
  // Fill placeholders so title spans all columns when merged
  for (let i = 0; i < (3 + totalDateSlots); i++) titleRow.push('')

  // Row 1: Module headers with colspans
  const headerRow1 = ['First Name', 'Last Name', 'Email', 'Phone Number']
  modulesForExport.forEach(m => {
    const slots = (datesSlotsByModule.get(m.id)?.slots || 0) + 1 // +1 for Total col
    headerRow1.push(m.name || 'Module')
    for (let i = 1; i < slots; i++) headerRow1.push('')
  })
  if (datesSlotsByModule.has('__unassigned__')) {
    const slots = datesSlotsByModule.get('__unassigned__').slots
    headerRow1.push('Unassigned')
    for (let i = 1; i < slots; i++) headerRow1.push('')
  }

  // Row 2: Dates + Total under each module block
  const headerRow2 = ['', '', '', '']
  modulesForExport.forEach(m => {
    const block = datesSlotsByModule.get(m.id) || { slots: 0, dates: [] }
    headerRow2.push(...(block.dates || []).map(d => d ? fmtDate(d) : '—'))
    headerRow2.push('Total')
  })
  if (datesSlotsByModule.has('__unassigned__')) {
    const block = datesSlotsByModule.get('__unassigned__')
    headerRow2.push(...(block.dates || []).map(d => fmtDate(d)))
  }

  // Data rows
  const dataRows = students.map(student => {
    const row = [student.firstName, student.lastName, student.email || '', student.phoneNumber || '']
    modulesForExport.forEach(m => {
      const block = datesSlotsByModule.get(m.id) || { dates: [] }
      let presentCount = 0
      for (const d of block.dates) {
        if (!d) { row.push(''); continue }
        const status = attendanceByModule?.[m.id]?.[d]?.data?.[student.id]
        if (status === 1) presentCount += 1
        // Use numeric values for export: 1 (present), 0 (absent), '' (no data / special day)
        row.push(status === 1 ? 1 : status === 0 ? 0 : '')
      }
      // Per-student module total
      row.push(presentCount)
    })
    if (datesSlotsByModule.has('__unassigned__')) {
      const block = datesSlotsByModule.get('__unassigned__')
      for (const d of block.dates) {
        const status = attendanceByModule?.['__unassigned__']?.[d]?.data?.[student.id]
        row.push(status === 1 ? 1 : status === 0 ? 0 : '')
      }
    }
    return row
  })

  // Spacer + Totals rows
  const spacerRow = new Array(4 + totalDateSlots).fill('')
  const totalsRow = new Array(4 + totalDateSlots).fill('')
  totalsRow[0] = 'Totals'
  // Fill per-date totals and per-module grand total in the Total columns
  let colIdx = 4
  modulesForExport.forEach((m, modIdx) => {
    const dates = (datesSlotsByModule.get(m.id)?.dates || [])
    let grandTotal = 0
    dates.forEach((d) => {
      let count = 0
      if (d) {
        students.forEach(s => { const v = attendanceByModule?.[m.id]?.[d]?.data?.[s.id]; if (v === 1) count += 1 })
        grandTotal += count
      }
      totalsRow[colIdx++] = d ? count : ''
    })
    totalsRow[colIdx++] = grandTotal // Total column for module
  })
  if (datesSlotsByModule.has('__unassigned__')) {
    const dates = datesSlotsByModule.get('__unassigned__').dates || []
    dates.forEach((d) => {
      let count = 0
      students.forEach(s => { const v = attendanceByModule?.['__unassigned__']?.[d]?.data?.[s.id]; if (v === 1) count += 1 })
      totalsRow[colIdx++] = count
    })
  }

  const wsData = [titleRow, headerRow1, headerRow2, ...dataRows, spacerRow, totalsRow]
  const ws = XLSX.utils.aoa_to_sheet(wsData)

  // Apply merges to emulate table layout
  ws['!merges'] = ws['!merges'] || []
  const lastCol = 3 + totalDateSlots
  // Merge title across all columns (row 0)
  ws['!merges'].push({ s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } })
  // Merge the first 4 headers vertically across row 1 and 2
  for (let c = 0; c < 4; c++) {
    ws['!merges'].push({ s: { r: 1, c }, e: { r: 2, c } })
  }
  // Merge module headers horizontally (row 1)
let mergeColPtr = 4
  modulesForExport.forEach(m => {
    const width = (datesSlotsByModule.get(m.id)?.slots || 0) + 1 // dates + Total
    if (width > 0) {
      ws['!merges'].push({ s: { r: 1, c: mergeColPtr }, e: { r: 1, c: mergeColPtr + width - 1 } })
      mergeColPtr += width
    }
  })
  if (datesSlotsByModule.has('__unassigned__')) {
    const width = datesSlotsByModule.get('__unassigned__').slots
    if (width > 0) ws['!merges'].push({ s: { r: 1, c: mergeColPtr }, e: { r: 1, c: mergeColPtr + width - 1 } })
  }

  // Basic styling: bold totals and thick right borders after module Total columns
  const styleCell = (r, c, style) => {
    const ref = XLSX.utils.encode_cell({ r, c })
    if (!ws[ref]) ws[ref] = { v: wsData[r]?.[c] ?? '', t: 's' }
    ws[ref].s = Object.assign({}, ws[ref].s || {}, style)
  }

  const firstDataRow = 3
  const spacerRowIdx = firstDataRow + students.length
  const totalsRowIdx = spacerRowIdx + 1

  // Bold per-student module totals (the Total column values for each module)
  let studentTotalColIdxStart = 4
  modulesForExport.forEach((m, idx) => {
    const slots = (datesSlotsByModule.get(m.id)?.slots || 0)
    const totalColIdx = studentTotalColIdxStart + slots
    for (let r = firstDataRow; r < firstDataRow + students.length; r++) {
      styleCell(r, totalColIdx, { font: { bold: true } })
    }
    studentTotalColIdxStart += (slots + 1)
  })

  // Bold totals row numbers and label
  for (let c = 0; c <= lastCol; c++) styleCell(totalsRowIdx, c, { font: { bold: true } })

  // Thick right border after each module Total column (header rows, data rows, totals row)
  const applyRightBorder = (r, c) => styleCell(r, c, { border: { right: { style: 'thick', color: { rgb: '000000' } } } })
  moduleTotalColIndices.forEach((cIdx) => {
    applyRightBorder(1, cIdx) // header row 1 (merged block rightmost)
    applyRightBorder(2, cIdx) // header row 2 'Total'
    for (let r = firstDataRow; r < spacerRowIdx; r++) applyRightBorder(r, cIdx)
    applyRightBorder(totalsRowIdx, cIdx)
  })

  // Create workbook and save
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, tabName)
  XLSX.writeFile(wb, `${fileBase}_attendance.xlsx`)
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
