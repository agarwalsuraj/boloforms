/**
 * API Routes for BoloForms Signature Engine
 *
 * Endpoints:
 * - POST /api/sign-pdf - Sign a PDF with field data
 * - POST /api/upload-pdf - Upload a PDF for signing
 * - GET /api/document/:id - Get document details
 * - GET /api/verify/:id - Verify document integrity
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');

// Use crypto.randomUUID() for UUID generation (built-in since Node 14.17)
const uuidv4 = () => crypto.randomUUID();

// Import utilities
const { signPdf, loadPdfBuffer, getPdfDimensions, percentToPdfPoints } = require('../utils/pdfUtils');
const {
  calculateHash,
  createIntegrityRecord,
  generateDocumentId,
  createTimestamp,
  verifyDocumentIntegrity,
} = require('../utils/hashUtils');

// Import model
const Document = require('../models/Document');

// Configure multer for PDF uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
});

/**
 * POST /api/sign-pdf
 *
 * Sign a PDF document by overlaying signature fields
 *
 * Request body:
 * {
 *   documentId: string,
 *   pdfUrl: string (URL or path to PDF),
 *   fields: [
 *     {
 *       id: string,
 *       type: 'signature' | 'text' | 'image' | 'date' | 'radio',
 *       pageNumber: number,
 *       position: { xPercent, yPercent, widthPercent, heightPercent },
 *       pdfCoordinates: { x, y, width, height }, // optional, pre-calculated
 *       value: any (base64 for images, string for text/date, boolean for radio)
 *     }
 *   ]
 * }
 */
router.post('/sign-pdf', async (req, res) => {
  try {
    const { documentId, pdfUrl, fields } = req.body;

    // Validate request
    if (!pdfUrl) {
      return res.status(400).json({
        success: false,
        error: 'PDF URL is required',
      });
    }

    if (!fields || !Array.isArray(fields)) {
      return res.status(400).json({
        success: false,
        error: 'Fields array is required',
      });
    }


    // Determine PDF source path
    let pdfSourcePath;
    if (pdfUrl.startsWith('http://') || pdfUrl.startsWith('https://')) {
      pdfSourcePath = pdfUrl;
    } else if (pdfUrl.startsWith('/')) {
      // Relative path - assume it's in the frontend public folder
      pdfSourcePath = path.join(__dirname, '../../frontend/public', pdfUrl);
    } else {
      pdfSourcePath = path.join(__dirname, '../uploads', pdfUrl);
    }

    // Load original PDF and calculate hash
    let originalPdfBuffer;
    try {
      originalPdfBuffer = await loadPdfBuffer(pdfSourcePath);
    } catch (err) {
      console.error('Error loading PDF:', err);
      return res.status(400).json({
        success: false,
        error: `Failed to load PDF: ${err.message}`,
      });
    }

    const originalHash = calculateHash(originalPdfBuffer);

    // Sign the PDF
    const { pdfBuffer: signedPdfBuffer, pageWidth, pageHeight } = await signPdf(
      originalPdfBuffer,
      fields
    );

    // Calculate signed PDF hash
    const signedHash = calculateHash(signedPdfBuffer);

    // Generate filename and save signed PDF
    const signedFilename = `signed_${documentId || uuidv4()}_${Date.now()}.pdf`;
    const signedPath = path.join(__dirname, '../signed', signedFilename);
    fs.writeFileSync(signedPath, signedPdfBuffer);

    // Create signed PDF URL
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const signedPdfUrl = `${baseUrl}/signed/${signedFilename}`;

    // Save to MongoDB (if connected)
    try {
      // Calculate pdfCoordinates for each field before saving
      const fieldsWithCoordinates = fields.map((field) => {
        if (field.pdfCoordinates) {
          return field; // Already has coordinates
        }
        // Calculate PDF coordinates from percentages using actual PDF dimensions
        const pdfCoords = percentToPdfPoints(field.position, pageWidth, pageHeight);
        return {
          ...field,
          pdfCoordinates: pdfCoords,
        };
      });

      const document = new Document({
        documentId: documentId || generateDocumentId(),
        originalPdf: {
          filename: path.basename(pdfSourcePath),
          url: pdfUrl,
          hash: originalHash,
          uploadedAt: new Date(),
        },
        signedPdf: {
          filename: signedFilename,
          url: signedPdfUrl,
          hash: signedHash,
          signedAt: new Date(),
        },
        fields: fieldsWithCoordinates,
        status: 'signed',
        metadata: {
          pdfWidth: pageWidth,
          pdfHeight: pageHeight,
        },
        auditTrail: [
          {
            action: 'created',
            timestamp: new Date(),
            details: { originalHash },
          },
          {
            action: 'signed',
            timestamp: new Date(),
            details: {
              fieldsCount: fields.length,
              signedHash,
            },
            ipAddress: req.ip,
            userAgent: req.get('User-Agent'),
          },
        ],
      });

      await document.save();
    } catch (dbError) {
      // MongoDB might not be connected, continue anyway
      console.warn('Could not save to MongoDB:', dbError.message);
    }

    // Return success response
    res.json({
      success: true,
      documentId: documentId || generateDocumentId(),
      signedPdfUrl,
      auditTrail: {
        originalHash,
        signedHash,
        algorithm: 'SHA-256',
        signedAt: createTimestamp(),
        fieldsCount: fields.length,
      },
    });
  } catch (error) {
    console.error('Error signing PDF:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to sign PDF',
    });
  }
});

/**
 * POST /api/upload-pdf
 *
 * Upload a PDF for signing
 */
router.post('/upload-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No PDF file uploaded',
      });
    }

    const pdfPath = req.file.path;
    const pdfBuffer = fs.readFileSync(pdfPath);
    const hash = calculateHash(pdfBuffer);
    const dimensions = await getPdfDimensions(pdfBuffer);

    const documentId = generateDocumentId();

    // Save to MongoDB
    try {
      const document = new Document({
        documentId,
        originalPdf: {
          filename: req.file.filename,
          url: `/uploads/${req.file.filename}`,
          hash,
          uploadedAt: new Date(),
        },
        status: 'draft',
        metadata: {
          pageCount: dimensions.length,
          pdfWidth: dimensions[0]?.width,
          pdfHeight: dimensions[0]?.height,
        },
        auditTrail: [
          {
            action: 'created',
            timestamp: new Date(),
            details: { hash },
            ipAddress: req.ip,
            userAgent: req.get('User-Agent'),
          },
        ],
      });

      await document.save();
    } catch (dbError) {
      console.warn('Could not save to MongoDB:', dbError.message);
    }

    res.json({
      success: true,
      documentId,
      filename: req.file.filename,
      pdfUrl: `/uploads/${req.file.filename}`,
      hash,
      dimensions,
    });
  } catch (error) {
    console.error('Error uploading PDF:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/document/:id
 *
 * Get document details by ID
 */
router.get('/document/:id', async (req, res) => {
  try {
    const document = await Document.findOne({ documentId: req.params.id });

    if (!document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found',
      });
    }

    // Add view to audit trail
    document.addAuditEntry('viewed', {}, req);
    await document.save();

    res.json({
      success: true,
      document: {
        documentId: document.documentId,
        status: document.status,
        originalPdf: document.originalPdf,
        signedPdf: document.signedPdf,
        fields: document.fields,
        metadata: document.metadata,
        auditTrail: document.auditTrail,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      },
    });
  } catch (error) {
    console.error('Error getting document:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/verify/:id
 *
 * Verify document integrity
 */
router.get('/verify/:id', async (req, res) => {
  try {
    const document = await Document.findOne({ documentId: req.params.id });

    if (!document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found',
      });
    }

    // Load current signed PDF and verify
    let verificationResult = null;
    if (document.signedPdf?.filename) {
      const signedPath = path.join(__dirname, '../signed', document.signedPdf.filename);
      if (fs.existsSync(signedPath)) {
        const currentPdf = fs.readFileSync(signedPath);
        verificationResult = verifyDocumentIntegrity(document, currentPdf);
      }
    }

    res.json({
      success: true,
      documentId: document.documentId,
      verification: verificationResult,
      auditTrail: {
        originalHash: document.originalPdf?.hash,
        signedHash: document.signedPdf?.hash,
        signedAt: document.signedPdf?.signedAt,
      },
    });
  } catch (error) {
    console.error('Error verifying document:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/documents
 *
 * List all documents
 */
router.get('/documents', async (req, res) => {
  try {
    const documents = await Document.find()
      .select('documentId status originalPdf.filename signedPdf.filename createdAt')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      documents,
    });
  } catch (error) {
    console.error('Error listing documents:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

module.exports = router;
