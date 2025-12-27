import React, { useState, useRef, useCallback, useEffect } from 'react';
import PDFViewer from './PDFViewer';
import DraggableField, { FIELD_CONFIGS } from './DraggableField';
import FieldToolbar from './FieldToolbar';
import SignatureModal from './SignatureModal';
import {
  pixelsToPercent,
  dimensionsToPercent,
  recalculateFieldPixels,
  prepareFieldForBackend,
} from '../utils/coordinateUtils';

// Simple UUID generator function (no external dependency)
const uuidv4 = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const PDFEditor = ({ pdfUrl, documentId, onSave, isSigningMode = false }) => {
  const [fields, setFields] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [pageDimensions, setPageDimensions] = useState({ width: 0, height: 0 });
  const [scale, setScale] = useState(1);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [activeSignatureFieldId, setActiveSignatureFieldId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  // Track container dimensions to force re-renders on resize
  const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });

  const containerRef = useRef(null);
  const dropZoneRef = useRef(null);
  const pdfPageRef = useRef(null);

  // Calculate field counts by page for thumbnail display
  const fieldCountsByPage = fields.reduce((acc, field) => {
    acc[field.pageNumber] = (acc[field.pageNumber] || 0) + 1;
    return acc;
  }, {});

  // Get the actual PDF page dimensions for coordinate calculations
  const getPdfPageDimensions = useCallback(() => {
    // Use the ref to the fields overlay/pdf page if available
    if (pdfPageRef.current) {
      const rect = pdfPageRef.current.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }
    // Fallback to pageDimensions from PDF.js
    if (pageDimensions.width > 0) {
      return { width: pageDimensions.width, height: pageDimensions.height };
    }
    return { width: 0, height: 0 };
  }, [pageDimensions]);

  // Recalculate field positions when container size changes
  const recalculateAllFields = useCallback(() => {
    const dims = getPdfPageDimensions();
    if (dims.width === 0) return;

    setFields((prevFields) =>
      prevFields.map((field) => recalculateFieldPixels(field, dims.width, dims.height))
    );
  }, [getPdfPageDimensions]);

  // Handle window resize - CRITICAL for responsiveness
  useEffect(() => {
    const handleResize = () => {
      // Small delay to ensure PDF viewer has resized first
      setTimeout(() => {
        recalculateAllFields();
      }, 100);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [recalculateAllFields]);

  // Use ResizeObserver for more reliable container size detection
  useEffect(() => {
    if (!pdfPageRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0) {
          // Update container dimensions state to trigger re-renders
          setContainerDimensions((prev) => {
            // Only update if dimensions actually changed
            if (prev.width !== width || prev.height !== height) {
              return { width, height };
            }
            return prev;
          });
          recalculateAllFields();
        }
      }
    });

    resizeObserver.observe(pdfPageRef.current);
    return () => resizeObserver.disconnect();
  }, [recalculateAllFields]);

  // Recalculate when page dimensions change
  useEffect(() => {
    if (pageDimensions.width > 0) {
      recalculateAllFields();
    }
  }, [pageDimensions, recalculateAllFields]);

  // Handle page dimensions from PDF viewer
  const handlePageDimensions = useCallback((dims) => {
    setPageDimensions(dims);
  }, []);

  // Add a new field
  const addField = useCallback(
    (type, dropX = 100, dropY = 100) => {
      const dims = getPdfPageDimensions();
      if (dims.width === 0) return;

      const config = FIELD_CONFIGS[type];

      // Calculate position relative to PDF page
      // dropX/dropY are relative to the drop zone, need to adjust for PDF page position
      let x = dropX;
      let y = dropY;

      // If we have the pdfPageRef, calculate offset from drop zone to PDF page
      if (pdfPageRef.current && dropZoneRef.current) {
        const dropRect = dropZoneRef.current.getBoundingClientRect();
        const pageRect = pdfPageRef.current.getBoundingClientRect();
        // Adjust coordinates to be relative to PDF page, not drop zone
        x = dropX - (pageRect.left - dropRect.left);
        y = dropY - (pageRect.top - dropRect.top);
      }

      // Ensure field is within PDF bounds
      const boundedX = Math.min(Math.max(0, x), dims.width - config.defaultWidth);
      const boundedY = Math.min(Math.max(0, y), dims.height - config.defaultHeight);

      // Calculate normalized percentages for responsive positioning
      const { xPercent, yPercent } = pixelsToPercent(boundedX, boundedY, dims.width, dims.height);
      const { widthPercent, heightPercent } = dimensionsToPercent(
        config.defaultWidth,
        config.defaultHeight,
        dims.width,
        dims.height
      );

      const newField = {
        id: uuidv4(),
        type,
        pageNumber: currentPage,
        position: {
          xPercent,
          yPercent,
          widthPercent,
          heightPercent,
        },
        pixels: {
          x: boundedX,
          y: boundedY,
          width: config.defaultWidth,
          height: config.defaultHeight,
        },
        value: null,
        createdAt: new Date().toISOString(),
      };

      setFields((prev) => [...prev, newField]);
      setSelectedFieldId(newField.id);
    },
    [currentPage, getPdfPageDimensions]
  );

  // Update field position/dimensions
  const updateField = useCallback(
    (fieldId, updates) => {
      const dims = getPdfPageDimensions();
      if (dims.width === 0) return;

      setFields((prevFields) =>
        prevFields.map((field) => {
          if (field.id !== fieldId) return field;

          // If pixels are being updated, recalculate percentages
          if (updates.pixels) {
            const { x, y, width, height } = updates.pixels;
            const { xPercent, yPercent } = pixelsToPercent(x, y, dims.width, dims.height);
            const { widthPercent, heightPercent } = dimensionsToPercent(width, height, dims.width, dims.height);

            return {
              ...field,
              pixels: updates.pixels,
              position: {
                xPercent,
                yPercent,
                widthPercent,
                heightPercent,
              },
            };
          }

          return { ...field, ...updates };
        })
      );
    },
    [getPdfPageDimensions]
  );

  // Delete a field
  const deleteField = useCallback((fieldId) => {
    setFields((prev) => prev.filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
  }, []);

  // Handle keyboard events
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedFieldId && !isSigningMode) {
          e.preventDefault();
          deleteField(selectedFieldId);
        }
      }
      if (e.key === 'Escape') {
        setSelectedFieldId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedFieldId, deleteField, isSigningMode]);

  // Handle drop on PDF
  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      const fieldType = e.dataTransfer.getData('fieldType');
      if (!fieldType || !dropZoneRef.current) return;

      const rect = dropZoneRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      addField(fieldType, x, y);
    },
    [addField]
  );

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  // Handle field value change (signing mode)
  const handleFieldValueChange = useCallback((fieldId, value) => {
    if (value === 'signature') {
      // Open signature modal
      setActiveSignatureFieldId(fieldId);
      setSignatureModalOpen(true);
    } else {
      // Update field value directly
      setFields((prev) =>
        prev.map((f) => (f.id === fieldId ? { ...f, value } : f))
      );
    }
  }, []);

  // Handle signature save
  const handleSignatureSave = useCallback(
    (signatureData) => {
      if (activeSignatureFieldId) {
        setFields((prev) =>
          prev.map((f) => (f.id === activeSignatureFieldId ? { ...f, value: signatureData } : f))
        );
      }
      setActiveSignatureFieldId(null);
    },
    [activeSignatureFieldId]
  );

  // Save/Submit document
  const handleSubmit = async () => {
    if (fields.length === 0) {
      alert('Please add at least one field to the document.');
      return;
    }

    setIsSaving(true);

    try {
      // Prepare fields for backend with PDF coordinates
      const preparedFields = fields.map((field) => prepareFieldForBackend(field));

      const payload = {
        documentId,
        fields: preparedFields,
        pdfUrl,
      };

      if (onSave) {
        await onSave(payload);
      }
    } catch (error) {
      console.error('Error saving document:', error);
      alert('Failed to save document. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Filter fields for current page
  const currentPageFields = fields.filter((f) => f.pageNumber === currentPage);

  return (
    <div className="pdf-editor">
      {/* Toolbar - only in editor mode */}
      {!isSigningMode && (
        <FieldToolbar onAddField={addField} disabled={pageDimensions.width === 0} />
      )}

      {/* Main Editor Area */}
      <div className="editor-main" ref={containerRef}>
        {/* Zoom Controls */}
        <div className="zoom-controls">
          <button onClick={() => setScale((s) => Math.max(0.5, s - 0.1))}>-</button>
          <span>{Math.round(scale * 100)}%</span>
          <button onClick={() => setScale((s) => Math.min(2, s + 0.1))}>+</button>
        </div>

        {/* PDF Viewer with Drop Zone */}
        <div
          className="pdf-drop-zone"
          ref={dropZoneRef}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => setSelectedFieldId(null)}
        >
          <PDFViewer
            pdfUrl={pdfUrl}
            onPageDimensions={handlePageDimensions}
            containerRef={containerRef}
            scale={scale}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onNumPagesChange={setNumPages}
            fieldCountsByPage={fieldCountsByPage}
          >
            {/* Render fields on current page */}
            <div className="fields-overlay" ref={pdfPageRef}>
              {currentPageFields.map((field) => (
                <DraggableField
                  key={`${field.id}-${Math.round(containerDimensions.width)}`}
                  field={field}
                  isSelected={selectedFieldId === field.id}
                  onSelect={setSelectedFieldId}
                  onUpdate={updateField}
                  onDelete={deleteField}
                  scale={scale}
                  isEditorMode={!isSigningMode}
                  onValueChange={handleFieldValueChange}
                  containerDimensions={containerDimensions}
                />
              ))}
            </div>
          </PDFViewer>
        </div>

        {/* Action Buttons */}
        <div className="editor-actions">
          {!isSigningMode && (
            <>
              <button
                className="btn btn-secondary"
                onClick={() => setFields([])}
                disabled={fields.length === 0}
              >
                Clear All Fields
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={fields.length === 0 || isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Template'}
              </button>
            </>
          )}
          {isSigningMode && (
            <button
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={isSaving}
            >
              {isSaving ? 'Signing...' : 'Complete & Sign'}
            </button>
          )}
        </div>

        {/* Field Count */}
        <div className="field-count">
          <span>{fields.length} field{fields.length !== 1 ? 's' : ''} total</span>
          {numPages > 1 && (
            <span className="page-field-count">
              ({currentPageFields.length} on page {currentPage})
            </span>
          )}
        </div>
      </div>

      {/* Signature Modal */}
      <SignatureModal
        isOpen={signatureModalOpen}
        onClose={() => {
          setSignatureModalOpen(false);
          setActiveSignatureFieldId(null);
        }}
        onSave={handleSignatureSave}
      />
    </div>
  );
};

export default PDFEditor;
