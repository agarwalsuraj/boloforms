import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const PDFViewer = ({
  pdfUrl,
  onPageDimensions,
  containerRef,
  scale = 1,
  currentPage,
  onPageChange,
  onNumPagesChange,
  fieldCountsByPage = {},
  children,
}) => {
  const [numPages, setNumPages] = useState(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [pageInputValue, setPageInputValue] = useState(currentPage);
  const pageRef = useRef(null);

  // Update page input when currentPage changes
  useEffect(() => {
    setPageInputValue(currentPage);
  }, [currentPage]);

  // Handle document load success
  const onDocumentLoadSuccess = useCallback(({ numPages }) => {
    setNumPages(numPages);
    setLoading(false);
    setError(null);
    if (onNumPagesChange) {
      onNumPagesChange(numPages);
    }
  }, [onNumPagesChange]);

  // Handle document load error
  const onDocumentLoadError = useCallback((error) => {
    console.error('Error loading PDF:', error);
    setError('Failed to load PDF document');
    setLoading(false);
  }, []);

  // Handle page load success - get actual dimensions
  const onPageLoadSuccess = useCallback(
    (page) => {
      const { width, height } = page;
      setPageWidth(width);

      if (onPageDimensions) {
        onPageDimensions({
          width,
          height,
          pageNumber: currentPage,
        });
      }
    },
    [onPageDimensions, currentPage]
  );

  // Calculate responsive width based on container
  const [containerWidth, setContainerWidth] = useState(800);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef?.current) {
        const width = containerRef.current.offsetWidth;
        setContainerWidth(Math.min(width - 40, 900)); // Max width 900px with padding
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [containerRef]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Only handle if not in an input field
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (currentPage > 1) onPageChange(currentPage - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (currentPage < numPages) onPageChange(currentPage + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        onPageChange(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        if (numPages) onPageChange(numPages);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, numPages, onPageChange]);

  // Handle page input change
  const handlePageInputChange = (e) => {
    const value = e.target.value;
    setPageInputValue(value);
  };

  // Handle page input submit
  const handlePageInputSubmit = (e) => {
    e.preventDefault();
    const pageNum = parseInt(pageInputValue, 10);
    if (pageNum >= 1 && pageNum <= numPages) {
      onPageChange(pageNum);
    } else {
      setPageInputValue(currentPage);
    }
  };

  // Handle page input blur
  const handlePageInputBlur = () => {
    const pageNum = parseInt(pageInputValue, 10);
    if (isNaN(pageNum) || pageNum < 1 || pageNum > numPages) {
      setPageInputValue(currentPage);
    }
  };

  return (
    <div className="pdf-viewer-container">
      {/* Page Navigation */}
      {numPages && numPages > 1 && (
        <div className="pdf-navigation-wrapper">
          <div className="pdf-navigation">
            {/* First & Previous */}
            <div className="nav-group">
              <button
                className="nav-btn"
                onClick={() => onPageChange(1)}
                disabled={currentPage <= 1}
                title="First page (Home)"
              >
                &#x21E4;
              </button>
              <button
                className="nav-btn"
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                disabled={currentPage <= 1}
                title="Previous page (Left Arrow)"
              >
                &#x2190;
              </button>
            </div>

            {/* Page Input */}
            <form onSubmit={handlePageInputSubmit} className="page-input-form">
              <span>Page</span>
              <input
                type="number"
                min="1"
                max={numPages}
                value={pageInputValue}
                onChange={handlePageInputChange}
                onBlur={handlePageInputBlur}
                className="page-input"
              />
              <span>of {numPages}</span>
            </form>

            {/* Next & Last */}
            <div className="nav-group">
              <button
                className="nav-btn"
                onClick={() => onPageChange(Math.min(numPages, currentPage + 1))}
                disabled={currentPage >= numPages}
                title="Next page (Right Arrow)"
              >
                &#x2192;
              </button>
              <button
                className="nav-btn"
                onClick={() => onPageChange(numPages)}
                disabled={currentPage >= numPages}
                title="Last page (End)"
              >
                &#x21E5;
              </button>
            </div>

            {/* Thumbnails toggle */}
            <button
              className={`nav-btn thumbnail-toggle ${showThumbnails ? 'active' : ''}`}
              onClick={() => setShowThumbnails(!showThumbnails)}
              title="Toggle page thumbnails"
            >
              &#x25A6;
            </button>
          </div>

          {/* Page Thumbnails */}
          {showThumbnails && (
            <div className="page-thumbnails">
              <Document file={pdfUrl} loading="">
                {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
                  <div
                    key={pageNum}
                    className={`thumbnail-item ${pageNum === currentPage ? 'active' : ''}`}
                    onClick={() => onPageChange(pageNum)}
                  >
                    <Page
                      pageNumber={pageNum}
                      width={80}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                    />
                    <div className="thumbnail-info">
                      <span className="thumbnail-page-num">{pageNum}</span>
                      {fieldCountsByPage[pageNum] > 0 && (
                        <span className="thumbnail-field-count">
                          {fieldCountsByPage[pageNum]} field{fieldCountsByPage[pageNum] !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </Document>
            </div>
          )}
        </div>
      )}

      {/* Loading State */}
      {loading && <div className="pdf-loading">Loading PDF...</div>}

      {/* Error State */}
      {error && <div className="pdf-error">{error}</div>}

      {/* PDF Document */}
      <div className="pdf-document-wrapper" ref={pageRef}>
        <Document
          file={pdfUrl}
          onLoadSuccess={onDocumentLoadSuccess}
          onLoadError={onDocumentLoadError}
          loading={<div className="pdf-loading">Loading PDF...</div>}
        >
          <div className="pdf-page-container" style={{ position: 'relative' }}>
            <Page
              pageNumber={currentPage}
              width={containerWidth * scale}
              onLoadSuccess={onPageLoadSuccess}
              renderTextLayer={true}
              renderAnnotationLayer={true}
            />
            {/* Overlay for drag-drop fields */}
            {children}
          </div>
        </Document>
      </div>

      {/* Zoom Controls */}
      <div className="pdf-info">
        {pageWidth > 0 && (
          <span>
            Rendered at: {Math.round(containerWidth * scale)}px width
          </span>
        )}
      </div>
    </div>
  );
};

export default PDFViewer;
