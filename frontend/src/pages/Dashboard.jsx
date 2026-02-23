import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import useAttendanceStore from '@/stores/attendanceStore'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { FileText, Plus, Trash2, Users, Calendar } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'react-hot-toast'
import anime from 'animejs'

const Dashboard = () => {
  const { attendanceSheets, deleteSheet, loadAllSheetsFromServer } = useAttendanceStore()

  useEffect(() => {
    // Hydrate data from DB on mount
    loadAllSheetsFromServer().catch(err => console.error('Failed to load sheets from server:', err))

    // Animate cards on mount
    anime({
      targets: '.sheet-card',
      translateY: [50, 0],
      opacity: [0, 1],
      delay: anime.stagger(100),
      duration: 800,
      easing: 'easeOutQuart'
    })
  }, [])

  const handleDeleteSheet = async (sheetName) => {
    if (window.confirm(`Are you sure you want to delete "${sheetName}"?`)) {
      try {
        await deleteSheet(sheetName)
        await loadAllSheetsFromServer()
        toast.success('Attendance sheet deleted successfully')
      } catch (e) {
        toast.error(`Failed to delete: ${e?.message || 'Unknown error'}`)
      }
    }
  }

  const sheets = Object.values(attendanceSheets)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
<h1 className="text-3xl font-bold tracking-tight text-primary">Dashboard</h1>
          <p className="text-muted-foreground">
            Manage your attendance sheets and track student participation
          </p>
        </div>
        <Button asChild>
          <Link to="/create">
            <Plus className="h-4 w-4 mr-2" />
            Create New Sheet
          </Link>
        </Button>
      </div>

      {sheets.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No attendance sheets yet</h3>
            <p className="text-muted-foreground mb-4">
              Create your first attendance sheet to get started
            </p>
            <Button asChild>
              <Link to="/create">
                <Plus className="h-4 w-4 mr-2" />
                Create Sheet
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sheets.map((sheet) => (
            <Card key={sheet.name} className="sheet-card hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl truncate">{sheet.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteSheet(sheet.name)}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Users className="h-4 w-4 mr-2" />
                    {sheet.students.length} students
                  </div>
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4 mr-2" />
                    {Object.keys(sheet.attendanceData).length} days recorded
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Created: {format(new Date(sheet.createdAt), 'MMM dd, yyyy')}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Modified: {format(new Date(sheet.lastModified), 'MMM dd, yyyy')}
                  </div>
                  <Button asChild className="w-full mt-4">
                    <Link to={`/sheet/${encodeURIComponent(sheet.name)}`}>
                      Open Sheet
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

export default Dashboard
