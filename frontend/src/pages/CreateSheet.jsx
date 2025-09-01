import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAttendanceStore from '@/stores/attendanceStore';
import { readExcelFile, validateStudentData } from '@/utils/fileUtils';
import { toast } from 'react-hot-toast';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const CreateSheet = () => {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [sheetName, setSheetName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [modules, setModules] = useState([]);
  const createAttendanceSheet = useAttendanceStore((state) => state.createAttendanceSheet);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const addModule = () => {
    setModules((prev) => [
      ...prev,
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, name: '', dayCount: 1 }
    ])
  }

  const updateModule = (id, patch) => {
    setModules((prev) => prev.map(m => m.id === id ? { ...m, ...patch } : m))
  }


  const handleCreateSheet = async () => {
    if (!file || !sheetName) {
      toast.error('Please provide a sheet name and select a file.');
      return;
    }

    try {
      setIsCreating(true);
      const students = await readExcelFile(file);
      try { console.log('[CreateSheet] students parsed from Excel:', JSON.stringify(students, null, 2)) } catch {}
      const errors = validateStudentData(students);
      if (errors.length) {
        errors.forEach((error) => toast.error(error));
        setIsCreating(false);
        return;
      }

      await createAttendanceSheet(sheetName, students, modules);
      toast.success('Attendance sheet created successfully!');
      navigate(`/sheet/${encodeURIComponent(sheetName)}`);
    } catch (error) {
      const message = error?.message?.includes('409') ? 'A sheet with this name already exists.' : error.message;
      toast.error(`Failed to create attendance sheet: ${message}`);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Card className="max-w-3xl mx-auto mt-10">
      <CardHeader>
        <CardTitle>Create New Attendance Sheet</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          <Input
            type="text"
            placeholder="Sheet Name"
            value={sheetName}
            onChange={(e) => setSheetName(e.target.value)}
          />
          <Input type="file" accept=".xlsx, .xls" onChange={handleFileChange} />

          <div className="border rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">Modules</h3>
              <Button type="button" variant="outline" onClick={addModule}>Add Module</Button>
            </div>
            {modules.length === 0 && (
              <p className="text-sm text-muted-foreground">No modules added yet. Add modules and specify the number of days (columns) for each.</p>
            )}
            <div className="space-y-4">
              {modules.map((m, idx) => (
                <div key={m.id} className="border rounded-md p-3">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                    <div className="md:col-span-2">
                      <label className="text-sm font-medium">Module Name</label>
                      <Input
                        type="text"
                        placeholder={`Module ${idx + 1}`}
                        value={m.name}
                        onChange={(e) => updateModule(m.id, { name: e.target.value })}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-sm font-medium">Number of days (columns)</label>
                      <Input
                        type="number"
                        min={1}
                        value={m.dayCount ?? 1}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10)
                          updateModule(m.id, { dayCount: isNaN(v) ? 1 : Math.max(1, v) })
                        }}
                      />
                      <div className="text-xs text-muted-foreground mt-1">Columns: {m.dayCount ?? 1}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button onClick={handleCreateSheet} className="w-full" disabled={isCreating}>
            {isCreating ? 'Creating...' : 'Create Sheet'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default CreateSheet;
