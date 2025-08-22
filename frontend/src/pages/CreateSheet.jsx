import React, { useState } from 'react';
import useAttendanceStore from '@/stores/attendanceStore';
import { readExcelFile, validateStudentData } from '@/utils/fileUtils';
import { toast } from 'react-hot-toast';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const CreateSheet = () => {
  const [file, setFile] = useState(null);
  const [sheetName, setSheetName] = useState('');
  const createAttendanceSheet = useAttendanceStore((state) => state.createAttendanceSheet);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleCreateSheet = async () => {
    if (!file || !sheetName) {
      toast.error('Please provide a sheet name and select a file.');
      return;
    }

    try {
      const students = await readExcelFile(file);
      const errors = validateStudentData(students);
      if (errors.length) {
        errors.forEach((error) => toast.error(error));
        return;
      }

      createAttendanceSheet(sheetName, students);
      toast.success('Attendance sheet created successfully!');
    } catch (error) {
      toast.error(`Failed to create attendance sheet: ${error.message}`);
    }
  };

  return (
    <Card className="max-w-lg mx-auto mt-10">
      <CardHeader>
        <CardTitle>Create New Attendance Sheet</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Input
            type="text"
            placeholder="Sheet Name"
            value={sheetName}
            onChange={(e) => setSheetName(e.target.value)}
          />
          <Input type="file" accept=".xlsx, .xls" onChange={handleFileChange} />
          <Button onClick={handleCreateSheet} className="w-full">
            Create Sheet
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default CreateSheet;

