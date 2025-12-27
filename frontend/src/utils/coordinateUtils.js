/**
 * Coordinate Conversion Utilities for PDF Signature Placement
 *
 * THE CORE PROBLEM:
 * =================
 * Browsers (Frontend) use CSS Pixels with origin at TOP-LEFT
 * PDFs (Backend) use Points (72 DPI) with origin at BOTTOM-LEFT
 *
 * THE SOLUTION:
 * =============
 * We store coordinates as PERCENTAGES relative to PDF dimensions.
 * This makes them responsive - they work regardless of screen size.
 *
 * COORDINATE SYSTEM:
 * - Frontend: (x, y) in pixels from top-left of rendered PDF
 * - Normalized: (xPercent, yPercent) as percentages (0-100) from top-left
 * - PDF Points: (x, y) in points from bottom-left
 *
 * STANDARD PDF DIMENSIONS (A4):
 * - Width: 595.28 points (8.27 inches at 72 DPI)
 * - Height: 841.89 points (11.69 inches at 72 DPI)
 */

// Standard A4 PDF dimensions in points
export const PDF_POINTS = {
  A4_WIDTH: 595.28,
  A4_HEIGHT: 841.89,
  LETTER_WIDTH: 612,
  LETTER_HEIGHT: 792,
};

/**
 * Convert pixel coordinates to normalized percentages
 * This allows the position to be screen-size independent
 *
 * @param {number} pixelX - X position in pixels from left
 * @param {number} pixelY - Y position in pixels from top
 * @param {number} containerWidth - Current rendered PDF container width
 * @param {number} containerHeight - Current rendered PDF container height
 * @returns {Object} - { xPercent, yPercent } normalized coordinates (0-100)
 */
export function pixelsToPercent(pixelX, pixelY, containerWidth, containerHeight) {
  const xPercent = (pixelX / containerWidth) * 100;
  const yPercent = (pixelY / containerHeight) * 100;

  return {
    xPercent: Math.max(0, Math.min(100, xPercent)),
    yPercent: Math.max(0, Math.min(100, yPercent)),
  };
}

/**
 * Convert normalized percentages back to pixels for current screen
 * Used when re-rendering fields on different screen sizes
 *
 * @param {number} xPercent - X percentage (0-100)
 * @param {number} yPercent - Y percentage (0-100)
 * @param {number} containerWidth - Current rendered PDF container width
 * @param {number} containerHeight - Current rendered PDF container height
 * @returns {Object} - { pixelX, pixelY } pixel coordinates for current screen
 */
export function percentToPixels(xPercent, yPercent, containerWidth, containerHeight) {
  const pixelX = (xPercent / 100) * containerWidth;
  const pixelY = (yPercent / 100) * containerHeight;

  return { pixelX, pixelY };
}

/**
 * Convert normalized percentages to PDF points
 *
 * CRITICAL TRANSFORMATION:
 * - Browser Y-axis: 0 at TOP, increases DOWNWARD
 * - PDF Y-axis: 0 at BOTTOM, increases UPWARD
 *
 * Formula for Y conversion:
 * pdfY = pdfHeight - (yPercent/100 * pdfHeight) - fieldHeight
 *
 * We subtract fieldHeight because the field's anchor point in browser
 * is top-left, but we need to position from bottom-left in PDF.
 *
 * @param {number} xPercent - X percentage (0-100)
 * @param {number} yPercent - Y percentage (0-100)
 * @param {number} widthPercent - Width as percentage of PDF width
 * @param {number} heightPercent - Height as percentage of PDF height
 * @param {number} pdfWidth - PDF width in points (default A4)
 * @param {number} pdfHeight - PDF height in points (default A4)
 * @returns {Object} - { x, y, width, height } in PDF points from bottom-left
 */
export function percentToPdfPoints(
  xPercent,
  yPercent,
  widthPercent,
  heightPercent,
  pdfWidth = PDF_POINTS.A4_WIDTH,
  pdfHeight = PDF_POINTS.A4_HEIGHT
) {
  // Convert percentages to PDF points
  const x = (xPercent / 100) * pdfWidth;
  const width = (widthPercent / 100) * pdfWidth;
  const height = (heightPercent / 100) * pdfHeight;

  // CRITICAL: Flip Y-axis and account for field height
  // Browser: y=0 at top, increases down
  // PDF: y=0 at bottom, increases up
  // We position from the top-left corner in browser, so we need to:
  // 1. Calculate position from top in PDF points: (yPercent/100) * pdfHeight
  // 2. Subtract from pdfHeight to flip axis
  // 3. Subtract field height because we want bottom-left of field
  const yFromTop = (yPercent / 100) * pdfHeight;
  const y = pdfHeight - yFromTop - height;

  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.max(0, width),
    height: Math.max(0, height),
  };
}

/**
 * Convert field dimensions from pixels to percentages
 *
 * @param {number} widthPx - Width in pixels
 * @param {number} heightPx - Height in pixels
 * @param {number} containerWidth - Container width in pixels
 * @param {number} containerHeight - Container height in pixels
 * @returns {Object} - { widthPercent, heightPercent }
 */
export function dimensionsToPercent(widthPx, heightPx, containerWidth, containerHeight) {
  return {
    widthPercent: (widthPx / containerWidth) * 100,
    heightPercent: (heightPx / containerHeight) * 100,
  };
}

/**
 * Convert percentage dimensions back to pixels
 *
 * @param {number} widthPercent - Width as percentage
 * @param {number} heightPercent - Height as percentage
 * @param {number} containerWidth - Container width in pixels
 * @param {number} containerHeight - Container height in pixels
 * @returns {Object} - { widthPx, heightPx }
 */
export function percentToDimensions(widthPercent, heightPercent, containerWidth, containerHeight) {
  return {
    widthPx: (widthPercent / 100) * containerWidth,
    heightPx: (heightPercent / 100) * containerHeight,
  };
}

/**
 * Calculate aspect ratio preserved dimensions for signature
 * When user draws a square box but uploads a wide signature,
 * we need to fit it without distortion.
 *
 * @param {number} imageWidth - Original image width
 * @param {number} imageHeight - Original image height
 * @param {number} boxWidth - Target box width
 * @param {number} boxHeight - Target box height
 * @returns {Object} - { width, height, offsetX, offsetY } for centered placement
 */
export function calculateAspectRatioFit(imageWidth, imageHeight, boxWidth, boxHeight) {
  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  let finalWidth, finalHeight;

  if (imageRatio > boxRatio) {
    // Image is wider than box - fit to width
    finalWidth = boxWidth;
    finalHeight = boxWidth / imageRatio;
  } else {
    // Image is taller than box - fit to height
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
 * Create a complete field position object for storage/transmission
 *
 * @param {Object} params - Field parameters
 * @returns {Object} - Complete field data ready for backend
 */
export function createFieldData({
  id,
  type,
  pixelX,
  pixelY,
  widthPx,
  heightPx,
  containerWidth,
  containerHeight,
  pageNumber,
  value = null,
}) {
  const { xPercent, yPercent } = pixelsToPercent(pixelX, pixelY, containerWidth, containerHeight);
  const { widthPercent, heightPercent } = dimensionsToPercent(widthPx, heightPx, containerWidth, containerHeight);

  return {
    id,
    type,
    pageNumber,
    // Normalized coordinates (screen-independent)
    position: {
      xPercent,
      yPercent,
      widthPercent,
      heightPercent,
    },
    // Current pixel values (for immediate rendering)
    pixels: {
      x: pixelX,
      y: pixelY,
      width: widthPx,
      height: heightPx,
    },
    value,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Recalculate pixel positions when screen size changes
 * This is what makes the fields "responsive"
 *
 * @param {Object} field - Field with normalized position
 * @param {number} newContainerWidth - New container width
 * @param {number} newContainerHeight - New container height
 * @returns {Object} - Updated field with new pixel values
 */
export function recalculateFieldPixels(field, newContainerWidth, newContainerHeight) {
  const { xPercent, yPercent, widthPercent, heightPercent } = field.position;
  const { pixelX, pixelY } = percentToPixels(xPercent, yPercent, newContainerWidth, newContainerHeight);
  const { widthPx, heightPx } = percentToDimensions(widthPercent, heightPercent, newContainerWidth, newContainerHeight);

  return {
    ...field,
    pixels: {
      x: pixelX,
      y: pixelY,
      width: widthPx,
      height: heightPx,
    },
  };
}

/**
 * Prepare field data for backend API
 * Sends normalized percentage coordinates - backend will convert to PDF points
 * using the actual PDF dimensions for accuracy
 *
 * @param {Object} field - Field with normalized position
 * @returns {Object} - Field data with percentage-based position
 */
export function prepareFieldForBackend(field) {
  // Only send percentage-based position to backend
  // Backend will convert to PDF points using actual PDF dimensions
  return {
    id: field.id,
    type: field.type,
    pageNumber: field.pageNumber,
    position: field.position,
    value: field.value,
  };
}
