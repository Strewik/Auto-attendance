import { useState, useCallback } from 'react'
import { readExcelFile, readCSVFile } from '@/utils/fileUtils'
import { toast } from 'react-hot-toast'

const useFileUpload = () => {
  const [isLoading, setIsLoading] = useState(false)
  const [uploadedData, setUploadedData] = useState(null)
  const [error, setError] = useState(null)

  const uploadExcelFile = useCallback(async (file) => {
    if (!file) {
      setError('No file selected')
      return null
    }

    setIsLoading(true)
    setError(null)

    try {
      const data = await readExcelFile(file)
      setUploadedData(data)
      toast.success('Excel file uploaded successfully')
      return data
    } catch (err) {
      const errorMessage = err.message || 'Failed to read Excel file'
      setError(errorMessage)
      toast.error(errorMessage)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  const uploadCSVFile = useCallback(async (file) => {
    if (!file) {
      setError('No file selected')
      return null
    }

    setIsLoading(true)
    setError(null)

    try {
      const data = await readCSVFile(file)
      setUploadedData(data)
      toast.success('CSV file uploaded successfully')
      return data
    } catch (err) {
      const errorMessage = err.message || 'Failed to read CSV file'
      setError(errorMessage)
      toast.error(errorMessage)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  const clearData = useCallback(() => {
    setUploadedData(null)
    setError(null)
  }, [])

  const validateFileType = useCallback((file, allowedTypes) => {
    if (!file) return false
    
    const fileExtension = file.name.split('.').pop().toLowerCase()
    return allowedTypes.includes(fileExtension)
  }, [])

  return {
    isLoading,
    uploadedData,
    error,
    uploadExcelFile,
    uploadCSVFile,
    clearData,
    validateFileType
  }
}

export default useFileUpload
