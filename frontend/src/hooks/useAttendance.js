import { useMemo } from 'react'
import useAttendanceStore from '@/stores/attendanceStore'
import { format, parseISO, startOfWeek, endOfWeek, eachDayOfInterval } from 'date-fns'

const useAttendance = (sheetName) => {
  const {
    attendanceSheets,
    students,
    attendanceData,
    updateAttendance,
    markSpecialDay,
    processCSVAttendance
  } = useAttendanceStore()

  const currentSheet = attendanceSheets[sheetName]

  // Calculate attendance statistics
  const attendanceStats = useMemo(() => {
    if (!currentSheet || !attendanceData) {
      return {
        totalDays: 0,
        totalClasses: 0,
        totalHolidays: 0,
        totalNoClass: 0,
        studentStats: []
      }
    }

    const dates = Object.keys(attendanceData)
    const totalDays = dates.length
    let totalClasses = 0
    let totalHolidays = 0
    let totalNoClass = 0

    dates.forEach(date => {
      const dayData = attendanceData[date]
      if (dayData.type === 'regular') {
        totalClasses++
      } else if (dayData.type === 'special') {
        if (dayData.specialType === 'holiday') {
          totalHolidays++
        } else {
          totalNoClass++
        }
      }
    })

    // Calculate per-student statistics
    const studentStats = students.map(student => {
      let present = 0
      let absent = 0
      let attendancePercentage = 0

      dates.forEach(date => {
        const dayData = attendanceData[date]
        if (dayData.type === 'regular') {
          const status = dayData.data[student.id]
          if (status === 1) {
            present++
          } else if (status === 0) {
            absent++
          }
        }
      })

      if (totalClasses > 0) {
        attendancePercentage = Math.round((present / totalClasses) * 100)
      }

      return {
        ...student,
        present,
        absent,
        attendancePercentage,
        totalClasses
      }
    })

    return {
      totalDays,
      totalClasses,
      totalHolidays,
      totalNoClass,
      studentStats
    }
  }, [currentSheet, attendanceData, students])

  // Get attendance for a specific date range
  const getAttendanceForDateRange = useMemo(() => {
    return (startDate, endDate) => {
      if (!attendanceData) return {}

      const start = parseISO(startDate)
      const end = parseISO(endDate)
      const datesInRange = eachDayOfInterval({ start, end })

      const rangeData = {}
      datesInRange.forEach(date => {
        const dateStr = format(date, 'yyyy-MM-dd')
        if (attendanceData[dateStr]) {
          rangeData[dateStr] = attendanceData[dateStr]
        }
      })

      return rangeData
    }
  }, [attendanceData])

  // Get weekly attendance summary
  const getWeeklyAttendance = useMemo(() => {
    return (date) => {
      const selectedDate = parseISO(date)
      const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 })
      const weekEnd = endOfWeek(selectedDate, { weekStartsOn: 1 })
      
      return getAttendanceForDateRange(
        format(weekStart, 'yyyy-MM-dd'),
        format(weekEnd, 'yyyy-MM-dd')
      )
    }
  }, [getAttendanceForDateRange])

  // Get attendance trends
  const getAttendanceTrends = useMemo(() => {
    if (!attendanceData || Object.keys(attendanceData).length === 0) {
      return []
    }

    const dates = Object.keys(attendanceData)
      .filter(date => attendanceData[date].type === 'regular')
      .sort()

    return dates.map(date => {
      const dayData = attendanceData[date]
      const totalPresent = Object.values(dayData.data).filter(status => status === 1).length
      const totalStudents = students.length
      const attendanceRate = totalStudents > 0 ? (totalPresent / totalStudents) * 100 : 0

      return {
        date,
        attendanceRate: Math.round(attendanceRate),
        present: totalPresent,
        absent: totalStudents - totalPresent,
        total: totalStudents
      }
    })
  }, [attendanceData, students])

  // Find students with low attendance
  const getLowAttendanceStudents = useMemo(() => {
    return (threshold = 75) => {
      return attendanceStats.studentStats.filter(
        student => student.attendancePercentage < threshold && student.totalClasses > 0
      ).sort((a, b) => a.attendancePercentage - b.attendancePercentage)
    }
  }, [attendanceStats])

  // Get perfect attendance students
  const getPerfectAttendanceStudents = useMemo(() => {
    return attendanceStats.studentStats.filter(
      student => student.attendancePercentage === 100 && student.totalClasses > 0
    )
  }, [attendanceStats])

  // Bulk update attendance
  const bulkUpdateAttendance = (date, studentIds, status) => {
    studentIds.forEach(studentId => {
      updateAttendance(date, studentId, status)
    })
  }

  // Export functions
  const exportAttendanceReport = () => {
    const reportData = {
      sheetName,
      generatedAt: new Date().toISOString(),
      summary: attendanceStats,
      trends: getAttendanceTrends,
      lowAttendance: getLowAttendanceStudents(),
      perfectAttendance: getPerfectAttendanceStudents
    }

    const dataStr = JSON.stringify(reportData, null, 2)
    const dataBlob = new Blob([dataStr], { type: 'application/json' })
    const url = URL.createObjectURL(dataBlob)
    
    const link = document.createElement('a')
    link.href = url
    link.download = `${sheetName}_attendance_report.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return {
    // Data
    currentSheet,
    students,
    attendanceData,
    attendanceStats,
    attendanceTrends: getAttendanceTrends,
    
    // Functions
    updateAttendance,
    markSpecialDay,
    processCSVAttendance,
    bulkUpdateAttendance,
    getAttendanceForDateRange,
    getWeeklyAttendance,
    getLowAttendanceStudents,
    getPerfectAttendanceStudents,
    exportAttendanceReport,
    
    // Computed values
    hasData: currentSheet && students.length > 0,
    totalStudents: students.length,
    totalDaysRecorded: Object.keys(attendanceData || {}).length
  }
}

export default useAttendance
