import React, { useEffect, useState } from 'react'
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
  MapPin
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
    setCurrentSheet,
    updateAttendance,
    markSpecialDay,
    processCSVAttendance
  } = useAttendanceStore()

  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [csvFile, setCsvFile] = useState(null)
  const [viewMode, setViewMode] = useState('day') // 'day', 'week', 'month'

  useEffect(() => {
    if (attendanceSheets[decodedSheetName]) {
      setCurrentSheet(decodedSheetName)
    }
  }, [decodedSheetName, attendanceSheets, setCurrentSheet])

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

  if (!attendanceSheets[decodedSheetName]) {
    return <Navigate to="/" replace />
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
      
      // Process the attendance for the selected date
      processCSVAttendance(selectedDate, csvData)
      
      // Force a re-render by updating the current sheet
      setCurrentSheet(decodedSheetName)
      
      // Count how many students are now marked present for this date
      const presentCount = Object.values(attendanceData[selectedDate]?.data || {}).filter(status => status === 1).length
      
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
      exportToExcel(decodedSheetName, students, attendanceData)
      toast.success('Attendance sheet exported successfully')
    } catch (error) {
      toast.error(`Failed to export: ${error.message}`)
    }
  }

  const toggleAttendance = (studentId) => {
    const currentStatus = attendanceData[selectedDate]?.data?.[studentId] || 0
    const newStatus = currentStatus === 1 ? 0 : 1
    updateAttendance(selectedDate, studentId, newStatus)
  }

  const markNoClass = () => {
    markSpecialDay(selectedDate, 'no-class')
    toast.success('Day marked as no class')
  }

  const markHoliday = () => {
    markSpecialDay(selectedDate, 'holiday')
    toast.success('Day marked as holiday')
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{decodedSheetName}</h1>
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
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Date Selection and Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <UserCheck className="h-4 w-4 mr-2 text-green-600" />
              Present
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.present}</div>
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

      {/* CSV Upload and Special Day Controls */}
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
            </div>
          </div>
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
                                  ? 'special-day text-pink-700'
                                  : status === 1
                                  ? 'attendance-present text-green-700'
                                  : status === 0
                                  ? 'attendance-absent text-red-700'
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
                                  ? 'special-day text-pink-700'
                                  : status === 1
                                  ? 'attendance-present text-green-700'
                                  : status === 0
                                  ? 'attendance-absent text-red-700'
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

      {/* Day View - Student List */}
      {viewMode === 'day' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Users className="h-5 w-5 mr-2" />
              Students - {format(new Date(selectedDate), 'EEEE, MMMM dd, yyyy')}
              {isSpecialDay && (
                <span className="ml-2 px-2 py-1 text-xs bg-pink-100 text-pink-700 rounded-full">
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
                            ? 'bg-green-500'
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
                            ? 'bg-pink-100 text-pink-700'
                            : status === 1
                            ? 'bg-green-100 text-green-700'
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
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default AttendanceSheet
