import React, { useEffect, useMemo, useState } from 'react'
import { useParams, Navigate } from 'react-router-dom'
import useAttendanceStore from '@/stores/attendanceStore'
import { readCSVFile, exportToExcel } from '@/utils/fileUtils'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { 
  Upload, 
  Download, 
  Calendar, 
  Users, 
  UserCheck, 
  UserX,
  AlertTriangle,
  Coffee,
  MapPin,
  Trash2
} from 'lucide-react'
import { format, startOfWeek, startOfMonth, endOfMonth, addDays, eachDayOfInterval } from 'date-fns'
import { toast } from 'react-hot-toast'
import anime from 'animejs'

const AttendanceSheet = () => {
  const { sheetName } = useParams()
  const decodedSheetName = decodeURIComponent(sheetName)
  
  const {
    attendanceSheets,
    currentSheet,
    students,
    attendanceData,
    attendanceByModule,
    setCurrentSheet,
    updateAttendance,
    markSpecialDay,
    processCSVAttendance,
    updateModulesForCurrentSheet,
    clearAttendanceForDate,
  } = useAttendanceStore()

  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [csvFile, setCsvFile] = useState(null)
  const [viewMode, setViewMode] = useState('day') // 'day', 'week', 'month', 'table'
  const [selectedModuleId, setSelectedModuleId] = useState('')
  const [managing, setManaging] = useState(false)
  const [draftModules, setDraftModules] = useState([])

  // derive modules and mapping for this sheet from store (FE-only config)
  const sheetConfig = attendanceSheets[decodedSheetName] || {}
  const modules = sheetConfig.modules || []
  const dateToModule = sheetConfig.dateToModule || {}

  useEffect(() => {
    // Hydrate current sheet once when the route param changes.
    // Avoid depending on attendanceSheets to prevent infinite loops.
    setCurrentSheet(decodedSheetName)
  }, [decodedSheetName])

  useEffect(() => {
    // Default selected module to the first available module when sheet or modules change
    if (!selectedModuleId && modules.length > 0) {
      setSelectedModuleId(modules[0].id)
    }
  }, [modules, selectedModuleId])

  useEffect(() => {
    // Keep draft in sync when toggling manage mode or modules change externally
    if (!managing) setDraftModules(modules.map(m => ({ ...m })))
  }, [modules, managing])

  useEffect(() => {
    // Animate student rows on mount
    anime({
      targets: '.student-row',
      translateX: [-50, 0],
      opacity: [0, 1],
      delay: anime.stagger(50),
      duration: 600,
      easing: 'easeOutQuart'
    })
  }, [students])

  // Avoid redirecting away while hydrating from backend; show a lightweight loading state
  const isHydrating = !attendanceSheets[decodedSheetName]
  // Render a skeleton while loading
  if (isHydrating) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4" />
          <div className="h-40 bg-gray-100 rounded" />
        </div>
      </div>
    )
  }

  const handleCSVUpload = async () => {
    if (!csvFile) {
      toast.error('Please select a CSV file')
      return
    }

    console.log(`Uploading CSV for date: ${selectedDate}`)
    console.log(`CSV file name: ${csvFile.name}`)
    
    try {
      const csvData = await readCSVFile(csvFile)
      console.log(`CSV processed, ${csvData.length} records found`)
      
      // Process the attendance for the selected date under the selected module
      const result = await processCSVAttendance(selectedDate, csvData, selectedModuleId)
      
      // Immediate feedback using returned counts; UI is already updated via state
      const presentCount = result?.presentCount ?? 0
      
      toast.success(`Attendance updated for ${selectedDate}! ${presentCount} students marked present.`)
      setCsvFile(null)
      
      // Clear the file input
      const fileInput = document.querySelector('input[type="file"]')
      if (fileInput) fileInput.value = ''
      
    } catch (error) {
      console.error('CSV processing error:', error)
      toast.error(`Failed to process CSV: ${error.message}`)
    }
  }

  const handleExport = () => {
    try {
      exportToExcel(decodedSheetName, students, modules, attendanceByModule, attendanceData)
      toast.success('Attendance sheet exported successfully')
    } catch (error) {
      toast.error(`Failed to export: ${error.message}`)
    }
  }

  const toggleAttendance = (studentId) => {
    const currentStatus = attendanceData[selectedDate]?.data?.[studentId] || 0
    const newStatus = currentStatus === 1 ? 0 : 1
    updateAttendance(selectedDate, studentId, newStatus, selectedModuleId)
  }

  const markNoClass = () => {
    markSpecialDay(selectedDate, 'no-class', selectedModuleId)
    toast.success('Day marked as no class')
  }

  const markHoliday = () => {
    markSpecialDay(selectedDate, 'holiday', selectedModuleId)
    toast.success('Day marked as holiday')
  }

  const handleClearDay = async () => {
    const confirmed = window.confirm(`Are you sure you want to clear attendance for ${selectedDate}?`)
    if (!confirmed) return
    try {
      await clearAttendanceForDate(selectedDate, selectedModuleId)
      toast.success(`Cleared attendance for ${selectedDate}${selectedModuleId ? ' (module)' : ''}`)
    } catch (e) {
      toast.error(`Failed to clear attendance: ${e?.message || 'Unknown error'}`)
    }
  }

  const getAttendanceStats = () => {
    const dayData = attendanceData[selectedDate]
    if (!dayData || dayData.type === 'special') {
      return { present: 0, absent: 0, total: students.length }
    }

    const present = Object.values(dayData.data).filter(status => status === 1).length
    return {
      present,
      absent: students.length - present,
      total: students.length
    }
  }

  const generateWeekDates = () => {
    const start = startOfWeek(new Date(selectedDate), { weekStartsOn: 1 })
    return Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }

  const generateMonthDates = () => {
    const start = startOfMonth(new Date(selectedDate))
    const end = endOfMonth(new Date(selectedDate))
    return eachDayOfInterval({ start, end })
  }

  const weekDates = generateWeekDates()
  const stats = getAttendanceStats()
  const dayData = attendanceData[selectedDate]
  const isSpecialDay = dayData?.type === 'special'

  // Build module-grouped date slots for table layout (per-module attendance)
  const modulesForRender = useMemo(() => {
    if (modules.length > 0) return modules
    // Fallback virtual module if none defined but we have recorded data
    const keys = Object.keys(attendanceByModule || {})
    if (keys.length > 0) {
      return [{ id: 'general', name: 'General', dayCount: Math.max(...keys.map(k => Object.keys(attendanceByModule[k] || {}).length)) }]
    }
    return []
  }, [modules, attendanceByModule])

  const specialDates = useMemo(() => Object.keys(attendanceData || {}).filter(d => attendanceData[d]?.type === 'special').sort(), [attendanceData])

  const datesSlotsByModule = useMemo(() => {
    const map = new Map()
    for (const m of modulesForRender) {
      const planned = (typeof m.dayCount === 'number' ? m.dayCount : 0)
      const modDates = Object.keys((attendanceByModule?.[m.id]) || {}).sort()
      const slots = planned
      let ordered = modDates.slice(0, slots)
      // Inject special dates so they show on the table if there is room
      for (const d of specialDates) {
        if (ordered.length >= slots) break
        if (!ordered.includes(d)) ordered.push(d)
      }
      ordered = ordered.sort()
      // pad with nulls to maintain colspan equal to planned slots
      while (ordered.length < slots) ordered.push(null)
      map.set(m.id, { slots, dates: ordered })
    }
    // Unassigned sessions (if any)
    const unassigned = attendanceByModule?.['__unassigned__'] || {}
    const unassignedDates = Object.keys(unassigned).sort()
    if (unassignedDates.length > 0) {
      map.set('__unassigned__', { slots: unassignedDates.length, dates: unassignedDates })
    }
    return map
  }, [modulesForRender, attendanceByModule, specialDates, attendanceData])

  const totalDateSlots = useMemo(() => {
    let total = 0
    // Each module contributes its date slots plus one Total column
    modulesForRender.forEach(m => { total += ((datesSlotsByModule.get(m.id)?.slots || 0) + 1) })
    // Include unassigned (dates only, no Total column)
    if (datesSlotsByModule.has('__unassigned__')) total += datesSlotsByModule.get('__unassigned__').slots
    return total
  }, [modulesForRender, datesSlotsByModule])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">{decodedSheetName}</h1>
          <p className="text-muted-foreground">
            Manage attendance for {students.length} students
          </p>
        </div>
        <div className="flex items-center space-x-2">
          {/* View Selection Buttons */}
          <div className="flex items-center border rounded-lg p-1">
            <Button 
              variant={viewMode === 'day' ? 'default' : 'ghost'} 
              size="sm"
              onClick={() => setViewMode('day')}
              className="px-3 py-1"
            >
              Day
            </Button>
            <Button 
              variant={viewMode === 'week' ? 'default' : 'ghost'} 
              size="sm"
              onClick={() => setViewMode('week')}
              className="px-3 py-1"
            >
              Week
            </Button>
            <Button 
              variant={viewMode === 'month' ? 'default' : 'ghost'} 
              size="sm"
              onClick={() => setViewMode('month')}
              className="px-3 py-1"
            >
              Month
            </Button>
            <Button 
              variant={viewMode === 'table' ? 'default' : 'ghost'} 
              size="sm"
              onClick={() => setViewMode('table')}
              className="px-3 py-1"
            >
              Table
            </Button>
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Date, Module Selection and Stats */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Selected Date</CardTitle>
          </CardHeader>
          <CardContent>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Module</CardTitle>
          </CardHeader>
          <CardContent>
            <select
              className="w-full border rounded p-2"
              value={selectedModuleId}
              onChange={(e) => setSelectedModuleId(e.target.value)}
            >
              {modules.map(m => (
                <option key={m.id} value={m.id}>{m.name || 'Untitled Module'}</option>
              ))}
              {modules.length === 0 && <option value="">No modules</option>}
            </select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <Users className="h-4 w-4 mr-2" />
              Total Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <UserCheck className="h-4 w-4 mr-2 brand-text-present" />
              Present
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold brand-text-present">{stats.present}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <UserX className="h-4 w-4 mr-2 text-red-600" />
              Absent
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.absent}</div>
          </CardContent>
        </Card>
      </div>

      {/* CSV Upload, Special Day Controls, and Manage Modules */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-center space-y-2 sm:space-y-0 sm:space-x-4">
            <div className="flex items-center space-x-2 flex-1">
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => setCsvFile(e.target.files[0])}
                className="flex-1"
              />
              <Button onClick={handleCSVUpload} disabled={!csvFile}>
                <Upload className="h-4 w-4 mr-2" />
                Upload CSV
              </Button>
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="outline" onClick={markNoClass}>
                <AlertTriangle className="h-4 w-4 mr-2" />
                No Class
              </Button>
              <Button variant="outline" onClick={markHoliday}>
                <MapPin className="h-4 w-4 mr-2" />
                Holiday
              </Button>
              <Button variant="outline" className="text-destructive" onClick={handleClearDay}>
                <Trash2 className="h-4 w-4 mr-2" />
                Clear Day
              </Button>
              <Button variant={managing ? 'default' : 'outline'} onClick={() => setManaging(!managing)}>
                {managing ? 'Close Manager' : 'Manage Modules'}
              </Button>
            </div>
          </div>

          {managing && (
            <div className="mt-6 border rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Edit Modules</h3>
                <div className="space-x-2">
                  <Button size="sm" variant="outline" onClick={() => setDraftModules([...draftModules, { id: `${Date.now()}_${Math.random().toString(36).slice(2,8)}`, name: '', dayCount: 1 }])}>Add Module</Button>
                  <Button size="sm" onClick={async () => {
                    await updateModulesForCurrentSheet(draftModules)
                    toast.success('Modules updated')
                    setManaging(false)
                  }}>Save Changes</Button>
                </div>
              </div>
              <div className="space-y-3">
                {draftModules.map((m, idx) => (
                  <div key={m.id} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end border p-3 rounded">
                    <div className="md:col-span-3">
                      <label className="text-sm font-medium">Name</label>
                      <Input value={m.name} placeholder={`Module ${idx+1}`} onChange={(e) => {
                        const v = e.target.value
                        setDraftModules(draftModules.map(x => x.id === m.id ? { ...x, name: v } : x))
                      }} />
                    </div>
                    <div className="md:col-span-1">
                      <label className="text-sm font-medium">Day count</label>
                      <Input type="number" min={1} value={m.dayCount ?? 1} onChange={(e) => {
                        const v = parseInt(e.target.value, 10)
                        setDraftModules(draftModules.map(x => x.id === m.id ? { ...x, dayCount: isNaN(v) ? 1 : Math.max(1, v) } : x))
                      }} />
                    </div>
                    <div className="md:col-span-1 flex justify-end">
                      <Button variant="ghost" className="text-destructive" onClick={() => setDraftModules(draftModules.filter(x => x.id !== m.id))}>Remove</Button>
                    </div>
                  </div>
                ))}
                {draftModules.length === 0 && (
                  <div className="text-sm text-muted-foreground">No modules. Click "Add Module" to create one.</div>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-3">Note: Removing a module hides its columns in the table but does not delete historical attendance records.</div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Week View */}
      {viewMode === 'week' && (
        <Card>
          <CardHeader>
            <CardTitle>Week View - {format(new Date(selectedDate), 'MMMM yyyy')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left p-2 border-b">Student</th>
                    {weekDates.map(date => (
                      <th key={date.toISOString()} className="text-center p-2 border-b min-w-20">
                        <div className="text-xs">{format(date, 'EEE')}</div>
                        <div className="text-sm">{format(date, 'dd')}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map(student => (
                    <tr key={student.id} className="student-row">
                      <td className="p-2 border-b font-medium">
                        {student.firstName} {student.lastName}
                      </td>
                      {weekDates.map(date => {
                        const dateStr = format(date, 'yyyy-MM-dd')
                        const dayData = attendanceData[dateStr]
                        const isSpecial = dayData?.type === 'special'
                        const status = dayData?.data?.[student.id]
                        
                        return (
                          <td key={dateStr} className="p-2 border-b text-center">
                            <div
                              className={`w-8 h-8 rounded-full mx-auto flex items-center justify-center text-xs font-medium cursor-pointer ${
                                isSpecial
                                  ? 'special-day brand-text-absent'
                                  : status === 1
                                  ? 'brand-pill-present'
                                  : status === 0 ?
                                  'attendance-absent text-red-700'
                                  : 'bg-gray-100 text-gray-400'
                              }`}
                              onClick={() => {
                                setSelectedDate(dateStr)
                                if (!isSpecial) toggleAttendance(student.id)
                              }}
                            >
                              {isSpecial ? (
                                dayData.specialType === 'holiday' ? <MapPin className="h-3 w-3" /> : <Coffee className="h-3 w-3" />
                              ) : (
                                status === 1 ? '✓' : status === 0 ? '✗' : '−'
                              )}
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Month View */}
      {viewMode === 'month' && (
        <Card>
          <CardHeader>
            <CardTitle>Month View - {format(new Date(selectedDate), 'MMMM yyyy')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left p-2 border-b">Student</th>
                    {generateMonthDates().map(date => (
                      <th key={date.toISOString()} className="text-center p-2 border-b min-w-12">
                        <div className="text-xs">{format(date, 'dd')}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map(student => (
                    <tr key={student.id} className="student-row">
                      <td className="p-2 border-b font-medium">
                        {student.firstName} {student.lastName}
                      </td>
                      {generateMonthDates().map(date => {
                        const dateStr = format(date, 'yyyy-MM-dd')
                        const dayData = attendanceData[dateStr]
                        const isSpecial = dayData?.type === 'special'
                        const status = dayData?.data?.[student.id]
                        
                        return (
                          <td key={dateStr} className="p-2 border-b text-center">
                            <div
                              className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-medium cursor-pointer ${
                                isSpecial
                                  ? 'special-day brand-text-absent'
                                  : status === 1
                                  ? 'brand-pill-present'
                                  : status === 0 ?
                                  'attendance-absent text-red-700'
                                  : 'bg-gray-100 text-gray-400'
                              }`}
                              onClick={() => {
                                setSelectedDate(dateStr)
                                if (!isSpecial) toggleAttendance(student.id)
                              }}
                            >
                              {isSpecial ? (
                                dayData.specialType === 'holiday' ? <MapPin className="h-2 w-2" /> : <Coffee className="h-2 w-2" />
                              ) : (
                                status === 1 ? '✓' : status === 0 ? '✗' : '−'
                              )}
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table View (module-grouped like table.html) */}
      {viewMode === 'table' && (
        <Card>
          <CardHeader>
            <CardTitle>Attendance Table</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center">
                <thead>
                  <tr>
                    <th colSpan={4 + totalDateSlots} className="p-2 bg-gray-200 text-lg font-semibold">Class Attendance Sheet</th>
                  </tr>
                  <tr>
                    <th rowSpan={2} className="border p-2">First Name</th>
                    <th rowSpan={2} className="border p-2">Last Name</th>
                    <th rowSpan={2} className="border p-2">Email</th>
                    <th rowSpan={2} className="border p-2">Phone Number</th>
                    {modulesForRender.map(m => {
                      const slots = (datesSlotsByModule.get(m.id)?.slots || 0) + 1 // +1 for Total
                      return (
                        <th key={m.id} className="border p-2 bg-gray-100 border-r-4 border-black" colSpan={slots}>
                          {m.name || 'Module'}
                        </th>
                      )
                    })}
                    {datesSlotsByModule.has('__unassigned__') && (
                      <th className="border p-2 bg-gray-100" colSpan={datesSlotsByModule.get('__unassigned__').slots}>Unassigned</th>
                    )}
                  </tr>
                  <tr>
                    {modulesForRender.map(m => (
                      <React.Fragment key={`hdr-${m.id}`}>
                        {(datesSlotsByModule.get(m.id)?.dates || []).map((d, idx) => {
                          const modCell = attendanceByModule?.[m.id]?.[d];
                          const isModSpecial = d && modCell?.type === 'special';
                          const specialType = isModSpecial ? modCell?.specialType : undefined;
                          return (
                            <th key={`${m.id}-${idx}`} className="border p-2 text-xs">
                              {d ? (
                                <div className="flex items-center justify-center space-x-1">
                                  <span>{format(new Date(d), 'dd-MMM')}</span>
                                  {isModSpecial && (
                                    specialType === 'holiday' ? (
                                      <MapPin className="h-3 w-3 text-amber-600" />
                                    ) : (
                                      <Coffee className="h-3 w-3 text-pink-600" />
                                    )
                                  )}
                                </div>
                              ) : '—'}
                            </th>
                          )
                        })}
                        <th className="border p-2 text-xs font-semibold border-r-4 border-black">Total</th>
                      </React.Fragment>
                    ))}
                    {datesSlotsByModule.has('__unassigned__') && (
                      (datesSlotsByModule.get('__unassigned__').dates || []).map((d, idx) => (
                        <th key={`unassigned-${idx}`} className="border p-2 text-xs">{format(new Date(d), 'dd-MMM')}</th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody>
                  {students.map(student => (
                    <tr key={student.id} className="student-row">
                      <td className="border p-2">{student.firstName}</td>
                      <td className="border p-2">{student.lastName}</td>
                      <td className="border p-2">{student.email || ''}</td>
                      <td className="border p-2">{student.phoneNumber || ''}</td>
                      {modulesForRender.map(m => {
                        const dates = (datesSlotsByModule.get(m.id)?.dates || [])
                        let presentCount = 0
                        const dateCells = dates.map((d, idx) => {
                          if (!d) return <td key={`${student.id}-${m.id}-${idx}`} className="border p-2">—</td>
                          const modCell = attendanceByModule?.[m.id]?.[d]
                          const isSpecial = modCell?.type === 'special'
                          if (isSpecial) {
                            return (
                              <td key={`${student.id}-${m.id}-${idx}`} className="border p-2 text-center">
                                <div className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-medium special-day`}>
                                  {modCell?.specialType === 'holiday' ? <MapPin className="h-3 w-3" /> : <Coffee className="h-3 w-3" />}
                                </div>
                              </td>
                            )
                          }
                          const status = attendanceByModule?.[m.id]?.[d]?.data?.[student.id]
                          if (status === 1) presentCount += 1
                          const className = status === 1
                            ? 'brand-pill-present'
                            : status === 0
                              ? 'attendance-absent text-red-700'
                              : 'bg-gray-100 text-gray-400'
                          return (
                            <td key={`${student.id}-${m.id}-${idx}`} className="border p-2 text-center">
                              <div className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-medium ${className}`}>
                                {status === 1 ? '✓' : status === 0 ? '✗' : '−'}
                              </div>
                            </td>
                          )
                        })
                        return (
                          <React.Fragment key={`${student.id}-${m.id}-block`}>
                            {dateCells}
                            <td className="border p-2 font-bold text-center border-r-4 border-black">{presentCount}</td>
                          </React.Fragment>
                        )
                      })}
                      {datesSlotsByModule.has('__unassigned__') && (
                        (datesSlotsByModule.get('__unassigned__').dates || []).map((d, idx) => {
                        const modCell = attendanceByModule?.['__unassigned__']?.[d]
                        const isSpecial = modCell?.type === 'special'
                          if (isSpecial) {
                            return (
                              <td key={`${student.id}-unassigned-${idx}`} className="border p-2 text-center">
                                <div className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-medium special-day`}>
                                  {modCell?.specialType === 'holiday' ? <MapPin className="h-3 w-3" /> : <Coffee className="h-3 w-3" />}
                                </div>
                              </td>
                            )
                          }
                          const status = attendanceByModule?.['__unassigned__']?.[d]?.data?.[student.id]
                          const className = status === 1
                            ? 'brand-pill-present'
                            : status === 0
                              ? 'attendance-absent text-red-700'
                              : 'bg-gray-100 text-gray-400'
                          return (
                            <td key={`${student.id}-unassigned-${idx}`} className="border p-2 text-center">
                              <div className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center text-xs font-medium ${className}`}>
                                {status === 1 ? '✓' : status === 0 ? '✗' : '−'}
                              </div>
                            </td>
                          )
                        })
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4 + totalDateSlots} className="p-2" />
                  </tr>
                  <tr>
                    <td className="border p-2 font-bold">Totals</td>
                    <td className="border p-2" />
                    <td className="border p-2" />
                    <td className="border p-2" />
                    {modulesForRender.map(m => {
                      const dates = (datesSlotsByModule.get(m.id)?.dates || [])
                      const perDateTotals = dates.map((d, idx) => {
                        if (!d) return <td key={`tot-${m.id}-${idx}`} className="border p-2 text-center"> </td>
                        let count = 0
                        students.forEach(s => {
                          const val = attendanceByModule?.[m.id]?.[d]?.data?.[s.id]
                          if (val === 1) count += 1
                        })
                        return <td key={`tot-${m.id}-${idx}`} className="border p-2 font-bold text-center">{count}</td>
                      })
                      const moduleGrandTotal = dates.reduce((sum, d) => {
                        if (!d) return sum
                        let c = 0
                        students.forEach(s => { const v = attendanceByModule?.[m.id]?.[d]?.data?.[s.id]; if (v === 1) c += 1 })
                        return sum + c
                      }, 0)
                      return (
                        <React.Fragment key={`totals-${m.id}`}>
                          {perDateTotals}
                          <td className="border p-2 font-bold text-center border-r-4 border-black">{moduleGrandTotal}</td>
                        </React.Fragment>
                      )
                    })}
                    {datesSlotsByModule.has('__unassigned__') && (
                      (datesSlotsByModule.get('__unassigned__').dates || []).map((d, idx) => {
                        if (!d) return <td key={`tot-unassigned-${idx}`} className="border p-2" />
                        let count = 0
                        students.forEach(s => { const v = attendanceByModule?.['__unassigned__']?.[d]?.data?.[s.id]; if (v === 1) count += 1 })
                        return <td key={`tot-unassigned-${idx}`} className="border p-2 font-bold text-center">{count}</td>
                      })
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Day View - Student List */}
      {viewMode === 'day' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Users className="h-5 w-5 mr-2" />
              Students - {format(new Date(selectedDate), 'EEEE, MMMM dd, yyyy')}
              {isSpecialDay && (
                <span className="ml-2 px-2 py-1 text-xs special-badge rounded-full">
                  {dayData.specialType === 'holiday' ? 'Holiday' : 'No Class'}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {students.map((student) => {
                const status = dayData?.data?.[student.id] || 0
                
                return (
                  <div
                    key={student.id}
                    className={`student-row flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                      isSpecialDay
                        ? 'special-day'
                        : status === 1
                        ? 'attendance-present border-green-200'
                        : 'attendance-absent border-red-200'
                    } ${!isSpecialDay ? 'hover:shadow-md' : ''}`}
                    onClick={() => !isSpecialDay && toggleAttendance(student.id)}
                  >
                    <div className="flex items-center space-x-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold ${
                          isSpecialDay
                            ? 'bg-pink-400'
                            : status === 1
                            ? 'brand-circle-present'
                            : 'bg-red-500'
                        }`}
                      >
                        {isSpecialDay ? (
                          dayData.specialType === 'holiday' ? <MapPin className="h-4 w-4" /> : <Coffee className="h-4 w-4" />
                        ) : status === 1 ? (
                          <UserCheck className="h-4 w-4" />
                        ) : (
                          <UserX className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="font-medium">
                          {student.firstName} {student.lastName}
                        </div>
                        {student.email && (
                          <div className="text-sm text-muted-foreground">
                            {student.email}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          isSpecialDay
                            ? 'special-badge'
                            : status === 1
                            ? 'brand-badge-present'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {isSpecialDay
                          ? dayData.specialType === 'holiday'
                            ? 'Holiday'
                            : 'No Class'
                          : status === 1
                          ? 'Present'
                          : 'Absent'}
                      </div>
                    </div>
                  </div>
                )}
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default AttendanceSheet
