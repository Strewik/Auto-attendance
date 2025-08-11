#!/usr/bin/env python3
"""
Simple web interface for attendance comparison
Allows users to upload CSV/Excel files and get attendance reports
"""

import os
import tempfile
from flask import Flask, render_template_string, request, jsonify, send_file
from werkzeug.utils import secure_filename
from enhanced_bidirectional_comparer import EnhancedBidirectionalComparer
import json

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size

UPLOAD_FOLDER = tempfile.gettempdir()
ALLOWED_EXTENSIONS = {'csv', 'xlsx', 'xls'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Attendance Comparer</title>
    <style>
        body { 
            font-family: Arial, sans-serif; 
            max-width: 800px; 
            margin: 0 auto; 
            padding: 20px; 
            background-color: #f5f5f5;
        }
        .container { 
            background: white; 
            padding: 30px; 
            border-radius: 10px; 
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .file-upload { 
            border: 2px dashed #ccc; 
            padding: 20px; 
            margin: 10px 0; 
            text-align: center; 
            border-radius: 5px;
            transition: border-color 0.3s;
        }
        .file-upload:hover { 
            border-color: #007bff; 
        }
        .file-upload input[type=file] { 
            margin: 10px 0; 
        }
        .settings { 
            background: #f8f9fa; 
            padding: 15px; 
            margin: 20px 0; 
            border-radius: 5px;
            border-left: 4px solid #007bff;
        }
        button { 
            background: #007bff; 
            color: white; 
            padding: 10px 20px; 
            border: none; 
            border-radius: 5px; 
            cursor: pointer; 
            font-size: 16px;
            transition: background 0.3s;
        }
        button:hover { 
            background: #0056b3; 
        }
        button:disabled { 
            background: #ccc; 
            cursor: not-allowed; 
        }
        .results { 
            margin-top: 20px; 
            padding: 15px; 
            background: #f8f9fa; 
            border-radius: 5px;
        }
        .success { 
            color: #28a745; 
        }
        .error { 
            color: #dc3545; 
        }
        .info { 
            color: #17a2b8; 
        }
        .match-item {
            background: #e8f5e8;
            padding: 8px;
            margin: 5px 0;
            border-radius: 3px;
            border-left: 3px solid #28a745;
        }
        .unmatch-item {
            background: #ffeaa7;
            padding: 8px;
            margin: 5px 0;
            border-radius: 3px;
            border-left: 3px solid #fdcb6e;
        }
        .absent-item {
            background: #fab1a0;
            padding: 8px;
            margin: 5px 0;
            border-radius: 3px;
            border-left: 3px solid #e17055;
        }
        .summary {
            font-size: 18px;
            font-weight: bold;
            text-align: center;
            padding: 15px;
            background: #e3f2fd;
            border-radius: 5px;
            margin: 20px 0;
        }
        .loading {
            display: none;
            text-align: center;
            padding: 20px;
        }
        .spinner {
            border: 4px solid #f3f3f3;
            border-top: 4px solid #007bff;
            border-radius: 50%;
            width: 40px;
            height: 40px;
            animation: spin 1s linear infinite;
            margin: 0 auto;
        }
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎯 Attendance Comparer</h1>
        <p>Upload your attendance CSV file and class list file to compare attendance automatically.</p>
        
        <form id="uploadForm" enctype="multipart/form-data">
            <div class="file-upload">
                <h3>📄 Attendance CSV File</h3>
                <p>Upload the CSV file containing participant names from your meeting/class</p>
                <input type="file" id="attendanceFile" name="attendance_file" accept=".csv" required>
                <div id="attendanceFileInfo"></div>
            </div>
            
            <div class="file-upload">
                <h3>📋 Class List File</h3>
                <p>Upload your class roster (Excel or CSV format)</p>
                <input type="file" id="classListFile" name="class_list_file" accept=".csv,.xlsx,.xls" required>
                <div id="classListFileInfo"></div>
            </div>
            
            <div class="settings">
                <h3>⚙️ Settings</h3>
                <label for="minMatches">Minimum matching name components:</label>
                <input type="number" id="minMatches" name="min_matches" value="2" min="1" max="5" 
                       title="How many name parts must match for a person to be considered present">
                <small style="display: block; margin-top: 5px; color: #666;">
                    Higher values = stricter matching (fewer false positives)<br>
                    Lower values = looser matching (may catch more variations)
                </small>
            </div>
            
            <button type="submit" id="compareButton">🔍 Compare Attendance</button>
        </form>
        
        <div class="loading" id="loading">
            <div class="spinner"></div>
            <p>Processing files...</p>
        </div>
        
        <div id="results"></div>
    </div>

    <script>
        document.getElementById('uploadForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const formData = new FormData(this);
            const button = document.getElementById('compareButton');
            const loading = document.getElementById('loading');
            const results = document.getElementById('results');
            
            // Show loading
            button.disabled = true;
            loading.style.display = 'block';
            results.innerHTML = '';
            
            try {
                const response = await fetch('/compare', {
                    method: 'POST',
                    body: formData
                });
                
                const data = await response.json();
                
                if (data.success) {
                    displayResults(data);
                } else {
                    results.innerHTML = `<div class="error">❌ Error: ${data.error}</div>`;
                }
            } catch (error) {
                results.innerHTML = `<div class="error">❌ Network error: ${error.message}</div>`;
            } finally {
                button.disabled = false;
                loading.style.display = 'none';
            }
        });
        
        function displayResults(data) {
            const results = document.getElementById('results');
            let html = '<div class="results">';
            
            // Summary
            html += `<div class="summary">
                📊 Summary: ${data.matched} attended, ${data.unmatched} unmatched, ${data.absent} absent
            </div>`;
            
            // Matched participants
            if (data.matched_participants.length > 0) {
                html += '<h3 class="success">✅ Matched Participants (' + data.matched_participants.length + ')</h3>';
                data.matched_participants.forEach(match => {
                    html += `<div class="match-item">
                        <strong>${match[0]}</strong> ↔ ${match[1]}
                    </div>`;
                });
            }
            
            // Unmatched participants
            if (data.unmatched_participants.length > 0) {
                html += '<h3 class="error">❌ Unmatched Participants (' + data.unmatched_participants.length + ')</h3>';
                data.unmatched_participants.forEach(participant => {
                    html += `<div class="unmatch-item">${participant}</div>`;
                });
            }
            
            // Absent class members
            if (data.class_not_attended.length > 0) {
                html += '<h3 class="info">📝 Class Members Not Attended (' + data.class_not_attended.length + ')</h3>';
                data.class_not_attended.forEach(member => {
                    html += `<div class="absent-item">${member}</div>`;
                });
            }
            
            // Download link
            if (data.download_link) {
                html += `<div style="text-align: center; margin-top: 20px;">
                    <a href="${data.download_link}" download style="
                        display: inline-block; 
                        background: #28a745; 
                        color: white; 
                        padding: 10px 20px; 
                        text-decoration: none; 
                        border-radius: 5px;
                    ">💾 Download Excel Report</a>
                </div>`;
            }
            
            html += '</div>';
            results.innerHTML = html;
        }
        
        // File info display
        document.getElementById('attendanceFile').addEventListener('change', function(e) {
            const info = document.getElementById('attendanceFileInfo');
            if (e.target.files[0]) {
                info.innerHTML = `<small class="info">📄 ${e.target.files[0].name} (${(e.target.files[0].size / 1024).toFixed(1)} KB)</small>`;
            }
        });
        
        document.getElementById('classListFile').addEventListener('change', function(e) {
            const info = document.getElementById('classListFileInfo');
            if (e.target.files[0]) {
                info.innerHTML = `<small class="info">📋 ${e.target.files[0].name} (${(e.target.files[0].size / 1024).toFixed(1)} KB)</small>`;
            }
        });
    </script>
</body>
</html>
"""

@app.route('/')
def index():
    return render_template_string(HTML_TEMPLATE)

@app.route('/compare', methods=['POST'])
def compare_attendance():
    try:
        # Check if files are present
        if 'attendance_file' not in request.files or 'class_list_file' not in request.files:
            return jsonify({'success': False, 'error': 'Both files are required'})
        
        attendance_file = request.files['attendance_file']
        class_list_file = request.files['class_list_file']
        
        if attendance_file.filename == '' or class_list_file.filename == '':
            return jsonify({'success': False, 'error': 'Please select both files'})
        
        if not (allowed_file(attendance_file.filename) and allowed_file(class_list_file.filename)):
            return jsonify({'success': False, 'error': 'Invalid file format'})
        
        # Get minimum matches setting
        min_matches = int(request.form.get('min_matches', 2))
        
        # Save uploaded files
        attendance_filename = secure_filename(attendance_file.filename)
        class_list_filename = secure_filename(class_list_file.filename)
        
        attendance_path = os.path.join(UPLOAD_FOLDER, attendance_filename)
        class_list_path = os.path.join(UPLOAD_FOLDER, class_list_filename)
        
        attendance_file.save(attendance_path)
        class_list_file.save(class_list_path)
        
        # Create comparer and run analysis
        comparer = EnhancedBidirectionalComparer()
        
        if not comparer.load_data(attendance_path, class_list_path):
            return jsonify({'success': False, 'error': 'Failed to load data files'})
        
        if not comparer.compare_attendance(min_matches=min_matches):
            return jsonify({'success': False, 'error': 'Failed to compare attendance'})
        
        # Export results
        output_filename = f"attendance_results_{attendance_filename}_{class_list_filename}.xlsx"
        output_path = os.path.join(UPLOAD_FOLDER, output_filename)
        comparer.export_results(output_path)
        
        # Clean up uploaded files
        os.remove(attendance_path)
        os.remove(class_list_path)
        
        return jsonify({
            'success': True,
            'matched': len(comparer.matched_participants),
            'unmatched': len(comparer.unmatched_participants),
            'absent': len(comparer.class_not_attended),
            'matched_participants': comparer.matched_participants,
            'unmatched_participants': comparer.unmatched_participants,
            'class_not_attended': comparer.class_not_attended,
            'download_link': f'/download/{output_filename}'
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/download/<filename>')
def download_file(filename):
    try:
        file_path = os.path.join(UPLOAD_FOLDER, filename)
        if os.path.exists(file_path):
            return send_file(file_path, as_attachment=True)
        else:
            return jsonify({'error': 'File not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("🌐 Starting Attendance Comparer Web Interface...")
    print("📋 Upload any CSV attendance file and Excel/CSV class list")
    print("🔗 Open: http://localhost:5000")
    print("\n💡 Features:")
    print("   • Multi-component name matching")
    print("   • Configurable matching strictness")
    print("   • Excel report export")
    print("   • Works with any file format")
    app.run(debug=True, host='0.0.0.0', port=5000)
