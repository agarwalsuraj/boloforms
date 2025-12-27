import React, { useState, useCallback, useRef } from 'react';
import './App.css';
import PDFEditor from './components/PDFEditor';
import axios from 'axios';

// API URL - change this based on environment
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

// Default sample PDF URL
const SAMPLE_PDF = '/sample.pdf';

function App() {
  const [mode, setMode] = useState('editor'); // 'editor' or 'signing'
  const [documentId, setDocumentId] = useState('doc_' + Date.now());
  const [signedPdfUrl, setSignedPdfUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState(SAMPLE_PDF);
  const [pdfFileName, setPdfFileName] = useState('sample.pdf');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Handle PDF file upload
  const handleFileUpload = useCallback(async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    if (file.type !== 'application/pdf') {
      alert('Please select a PDF file');
      return;
    }

    // Validate file size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
      alert('File size must be less than 50MB');
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('pdf', file);

      const response = await axios.post(`${API_URL}/api/upload-pdf`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.success) {
        // Use the full URL from backend
        const uploadedPdfUrl = `${API_URL}${response.data.pdfUrl}`;
        setPdfUrl(uploadedPdfUrl);
        setPdfFileName(file.name);
        setDocumentId(response.data.documentId);
        setSignedPdfUrl(null); // Clear any previous signed PDF
        alert('PDF uploaded successfully!');
      }
    } catch (error) {
      console.error('Error uploading PDF:', error);
      alert('Failed to upload PDF. Please check if the backend is running.');
    } finally {
      setUploading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, []);

  // Reset to sample PDF
  const handleUseSamplePdf = useCallback(() => {
    setPdfUrl(SAMPLE_PDF);
    setPdfFileName('sample.pdf');
    setDocumentId('doc_' + Date.now());
    setSignedPdfUrl(null);
  }, []);

  // Handle template save (Editor mode)
  const handleSaveTemplate = useCallback(async (templateData) => {
    alert('Template saved! Switch to Signing mode to fill and sign.');
  }, []);

  // Handle document signing (Signing mode)
  const handleSignDocument = useCallback(async (signedData) => {
    setLoading(true);

    try {
      const response = await axios.post(`${API_URL}/api/sign-pdf`, {
        documentId: signedData.documentId,
        pdfUrl: signedData.pdfUrl,
        fields: signedData.fields,
      });

      if (response.data.success) {
        setSignedPdfUrl(response.data.signedPdfUrl);
        alert('Document signed successfully!');
      }
    } catch (error) {
      console.error('Error signing document:', error);
      alert('Failed to sign document. Please check if the backend is running.');
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <h1>BoloForms Signature Engine</h1>
        <p>Drag & drop signature fields on PDF documents</p>
      </header>

      {/* Main Content */}
      <main className="app-content">
        {/* PDF Upload Section */}
        <div className="pdf-upload-section">
          <div className="current-pdf-info">
            <span className="pdf-icon">PDF</span>
            <span className="pdf-name">{pdfFileName}</span>
          </div>
          <div className="upload-controls">
            <label className="upload-btn btn btn-secondary">
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileUpload}
                ref={fileInputRef}
                disabled={uploading}
                style={{ display: 'none' }}
              />
              {uploading ? 'Uploading...' : 'Upload PDF'}
            </label>
            {pdfUrl !== SAMPLE_PDF && (
              <button
                className="btn btn-secondary"
                onClick={handleUseSamplePdf}
                disabled={uploading}
              >
                Use Sample PDF
              </button>
            )}
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mode-tabs">
          <button
            className={`mode-tab ${mode === 'editor' ? 'active' : ''}`}
            onClick={() => setMode('editor')}
          >
            Editor Mode
          </button>
          <button
            className={`mode-tab ${mode === 'signing' ? 'active' : ''}`}
            onClick={() => setMode('signing')}
          >
            Signing Mode
          </button>
        </div>

        {/* Loading Overlay */}
        {(loading || uploading) && (
          <div className="loading-overlay">
            <div className="loading-spinner">
              {uploading ? 'Uploading PDF...' : 'Signing document...'}
            </div>
          </div>
        )}

        {/* PDF Editor */}
        <PDFEditor
          key={pdfUrl} // Force re-render when PDF changes
          pdfUrl={pdfUrl}
          documentId={documentId}
          isSigningMode={mode === 'signing'}
          onSave={mode === 'signing' ? handleSignDocument : handleSaveTemplate}
        />

        {/* Signed PDF Download */}
        {signedPdfUrl && (
          <div className="signed-pdf-section">
            <h3>Signed Document Ready!</h3>
            <a
              href={signedPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              Download Signed PDF
            </a>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
