/**
 * PDF Utilities for Signature Injection
 *
 * This module handles:
 * 1. Coordinate conversion (pixels/percentages to PDF points)
 * 2. Signature/image overlay with aspect ratio preservation
 * 3. Text, date, and checkbox rendering
 *
 * COORDINATE SYSTEM EXPLANATION:
 * ==============================
 * Browser (Frontend):
 *   - Origin: TOP-LEFT corner
 *   - Units: CSS Pixels
 *   - Y-axis: Increases DOWNWARD
 *
 * PDF (Backend):
 *   - Origin: BOTTOM-LEFT corner
 *   - Units: Points (72 per inch)
 *   - Y-axis: Increases UPWARD
 *
 * Standard A4 PDF: 595.28 x 841.89 points
 *
 * CONVERSION FORMULA:
 *   pdfX = (xPercent / 100) * pdfWidth
 *   pdfY = pdfHeight - (yPercent / 100) * pdfHeight - fieldHeight
 *
 * The Y conversion:
 *   1. Convert percentage to points from top: (yPercent/100) * pdfHeight
 *   2. Subtract from pdfHeight to flip coordinate system
 *   3. Subtract fieldHeight because we position from field's bottom-left in PDF
 */

const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');

// Standard PDF dimensions in points
const PDF_DIMENSIONS = {
  A4_WIDTH: 595.28,
  A4_HEIGHT: 841.89,
  LETTER_WIDTH: 612,
  LETTER_HEIGHT: 792,
};

/**
 * Convert percentage-based coordinates to PDF points
 *
 * @param {Object} position - Position with xPercent, yPercent, widthPercent, heightPercent
 * @param {number} pdfWidth - PDF page width in points
 * @param {number} pdfHeight - PDF page height in points
 * @returns {Object} - { x, y, width, height } in PDF points
 */
function percentToPdfPoints(position, pdfWidth, pdfHeight) {
  const { xPercent, yPercent, widthPercent, heightPercent } = position;

  // Convert percentages to PDF points
  const x = (xPercent / 100) * pdfWidth;
  const width = (widthPercent / 100) * pdfWidth;
  const height = (heightPercent / 100) * pdfHeight;

  // CRITICAL Y-AXIS CONVERSION:
  // Browser: y=0 at top, increases downward
  // PDF: y=0 at bottom, increases upward
  //
  // Step 1: Calculate y position from top in points
  const yFromTop = (yPercent / 100) * pdfHeight;

  // Step 2: Convert to PDF coordinate (from bottom)
  // Subtract yFromTop from pdfHeight to flip the axis
  // Subtract height because PDF positions from bottom-left of element
  const y = pdfHeight - yFromTop - height;

  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.max(0, width),
    height: Math.max(0, height),
  };
}

/**
 * Calculate aspect ratio preserved dimensions for images
 * Fits image within box without distortion, centered
 *
 * @param {number} imageWidth - Original image width
 * @param {number} imageHeight - Original image height
 * @param {number} boxWidth - Target box width
 * @param {number} boxHeight - Target box height
 * @returns {Object} - { width, height, offsetX, offsetY }
 */
function calculateAspectRatioFit(imageWidth, imageHeight, boxWidth, boxHeight) {
  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  let finalWidth, finalHeight;

  if (imageRatio > boxRatio) {
    // Image is wider than box - constrain by width
    finalWidth = boxWidth;
    finalHeight = boxWidth / imageRatio;
  } else {
    // Image is taller than box - constrain by height
    finalHeight = boxHeight;
    finalWidth = boxHeight * imageRatio;
  }

  // Calculate offset to center the image in the box
  const offsetX = (boxWidth - finalWidth) / 2;
  const offsetY = (boxHeight - finalHeight) / 2;

  return {
    width: finalWidth,
    height: finalHeight,
    offsetX,
    offsetY,
  };
}

/**
 * Load PDF from URL or file path
 *
 * @param {string} pdfSource - URL or file path
 * @returns {Promise<Buffer>} - PDF buffer
 */
async function loadPdfBuffer(pdfSource) {
  if (pdfSource.startsWith('http://') || pdfSource.startsWith('https://')) {
    const response = await fetch(pdfSource);
    return Buffer.from(await response.arrayBuffer());
  } else {
    // Assume it's a file path
    const filePath = path.resolve(pdfSource);
    return fs.readFileSync(filePath);
  }
}

/**
 * Extract base64 image data and convert to buffer
 *
 * @param {string} base64String - Base64 encoded image (with or without data URI prefix)
 * @returns {Object} - { buffer, mimeType }
 */
function parseBase64Image(base64String) {
  let mimeType = 'image/png';
  let base64Data = base64String;

  // Check if it's a data URI
  if (base64String.startsWith('data:')) {
    const matches = base64String.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      mimeType = matches[1];
      base64Data = matches[2];
    }
  }

  return {
    buffer: Buffer.from(base64Data, 'base64'),
    mimeType,
  };
}

/**
 * Sign a PDF document by overlaying fields
 *
 * @param {Buffer|string} pdfSource - PDF buffer or URL/path
 * @param {Array} fields - Array of field objects with position and value
 * @returns {Promise<Object>} - { pdfBuffer, pageWidth, pageHeight }
 */
async function signPdf(pdfSource, fields) {
  // Load the PDF
  let pdfBuffer;
  if (Buffer.isBuffer(pdfSource)) {
    pdfBuffer = pdfSource;
  } else {
    pdfBuffer = await loadPdfBuffer(pdfSource);
  }

  // Load PDF document
  const pdfDoc = await PDFDocument.load(pdfBuffer);
  const pages = pdfDoc.getPages();

  // Get first page dimensions (for reference)
  const firstPage = pages[0];
  const { width: pdfWidth, height: pdfHeight } = firstPage.getSize();

  // Embed font for text fields
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Process each field
  for (const field of fields) {
    const pageIndex = (field.pageNumber || 1) - 1; // Convert to 0-based index

    if (pageIndex >= pages.length) {
      console.warn(`Page ${field.pageNumber} does not exist, skipping field`);
      continue;
    }

    const page = pages[pageIndex];
    const pageSize = page.getSize();

    // Convert percentage coordinates to PDF points
    let coords;
    if (field.pdfCoordinates) {
      // Already converted on frontend
      coords = field.pdfCoordinates;
    } else if (field.position) {
      // Convert from percentages
      coords = percentToPdfPoints(field.position, pageSize.width, pageSize.height);
    } else {
      console.warn('Field missing position data, skipping');
      continue;
    }

    // Skip if no value
    if (field.value === null || field.value === undefined) {
      continue;
    }

    // Render based on field type
    switch (field.type) {
      case 'signature':
      case 'image':
        await renderImage(pdfDoc, page, coords, field.value);
        break;

      case 'text':
        renderText(page, font, coords, field.value);
        break;

      case 'date':
        renderText(page, font, coords, formatDate(field.value));
        break;

      case 'radio':
        renderCheckbox(page, coords, field.value);
        break;

      default:
        console.warn(`Unknown field type: ${field.type}`);
    }
  }

  // Save the modified PDF
  const signedPdfBuffer = await pdfDoc.save();

  return {
    pdfBuffer: Buffer.from(signedPdfBuffer),
    pageWidth: pdfWidth,
    pageHeight: pdfHeight,
  };
}

/**
 * Render an image (signature or uploaded image) on the PDF
 */
async function renderImage(pdfDoc, page, coords, base64Image) {
  try {
    const { buffer, mimeType } = parseBase64Image(base64Image);

    let image;
    if (mimeType === 'image/png') {
      image = await pdfDoc.embedPng(buffer);
    } else if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
      image = await pdfDoc.embedJpg(buffer);
    } else {
      // Try PNG by default
      image = await pdfDoc.embedPng(buffer);
    }

    // Calculate aspect-ratio preserved dimensions
    const imageDims = image.scale(1);
    const fit = calculateAspectRatioFit(
      imageDims.width,
      imageDims.height,
      coords.width,
      coords.height
    );

    // Draw the image centered within the field bounds
    page.drawImage(image, {
      x: coords.x + fit.offsetX,
      y: coords.y + fit.offsetY,
      width: fit.width,
      height: fit.height,
    });
  } catch (error) {
    console.error('Error rendering image:', error.message);
  }
}

/**
 * Render text on the PDF
 */
function renderText(page, font, coords, text) {
  if (!text) return;

  // Calculate font size to fit within the field height
  const fontSize = Math.min(coords.height * 0.7, 14);

  page.drawText(String(text), {
    x: coords.x + 4, // Small padding
    y: coords.y + (coords.height - fontSize) / 2 + 2, // Vertically center
    size: fontSize,
    font,
    color: rgb(0, 0, 0),
  });
}

/**
 * Render checkbox on the PDF
 */
function renderCheckbox(page, coords, isChecked) {
  // Draw checkbox border
  page.drawRectangle({
    x: coords.x,
    y: coords.y,
    width: coords.width,
    height: coords.height,
    borderColor: rgb(0, 0, 0),
    borderWidth: 1,
  });

  // Draw checkmark if checked
  if (isChecked) {
    const padding = coords.width * 0.2;
    const centerX = coords.x + coords.width / 2;
    const centerY = coords.y + coords.height / 2;
    const size = Math.min(coords.width, coords.height) - padding * 2;

    // Draw X mark
    page.drawLine({
      start: { x: coords.x + padding, y: coords.y + padding },
      end: { x: coords.x + coords.width - padding, y: coords.y + coords.height - padding },
      thickness: 2,
      color: rgb(0, 0, 0),
    });
    page.drawLine({
      start: { x: coords.x + padding, y: coords.y + coords.height - padding },
      end: { x: coords.x + coords.width - padding, y: coords.y + padding },
      thickness: 2,
      color: rgb(0, 0, 0),
    });
  }
}

/**
 * Format date for display
 */
function formatDate(dateString) {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateString;
  }
}

/**
 * Get PDF dimensions
 */
async function getPdfDimensions(pdfSource) {
  let pdfBuffer;
  if (Buffer.isBuffer(pdfSource)) {
    pdfBuffer = pdfSource;
  } else {
    pdfBuffer = await loadPdfBuffer(pdfSource);
  }

  const pdfDoc = await PDFDocument.load(pdfBuffer);
  const pages = pdfDoc.getPages();

  return pages.map((page, index) => {
    const { width, height } = page.getSize();
    return { pageNumber: index + 1, width, height };
  });
}

module.exports = {
  signPdf,
  percentToPdfPoints,
  calculateAspectRatioFit,
  loadPdfBuffer,
  getPdfDimensions,
  PDF_DIMENSIONS,
};
