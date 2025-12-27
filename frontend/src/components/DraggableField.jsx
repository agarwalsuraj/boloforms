import React, { useCallback } from 'react';
import { Rnd } from 'react-rnd';

// Field type configurations
const FIELD_CONFIGS = {
  signature: {
    label: 'Signature',
    icon: '✍️',
    defaultWidth: 200,
    defaultHeight: 80,
    minWidth: 100,
    minHeight: 40,
    color: '#4A90D9',
    bgColor: 'rgba(74, 144, 217, 0.1)',
  },
  text: {
    label: 'Text Box',
    icon: 'T',
    defaultWidth: 180,
    defaultHeight: 35,
    minWidth: 80,
    minHeight: 25,
    color: '#2ECC71',
    bgColor: 'rgba(46, 204, 113, 0.1)',
  },
  image: {
    label: 'Image',
    icon: '🖼️',
    defaultWidth: 150,
    defaultHeight: 150,
    minWidth: 50,
    minHeight: 50,
    color: '#9B59B6',
    bgColor: 'rgba(155, 89, 182, 0.1)',
  },
  date: {
    label: 'Date',
    icon: '📅',
    defaultWidth: 150,
    defaultHeight: 35,
    minWidth: 100,
    minHeight: 30,
    color: '#E67E22',
    bgColor: 'rgba(230, 126, 34, 0.1)',
  },
  radio: {
    label: 'Radio',
    icon: '◉',
    defaultWidth: 24,
    defaultHeight: 24,
    minWidth: 18,
    minHeight: 18,
    color: '#E74C3C',
    bgColor: 'rgba(231, 76, 60, 0.1)',
  },
};

const DraggableField = ({
  field,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
  containerBounds,
  scale = 1,
  isEditorMode = true,
  onValueChange,
  containerDimensions, // Used to trigger re-renders on resize
}) => {
  const config = FIELD_CONFIGS[field.type] || FIELD_CONFIGS.text;

  // Handle drag stop - update position
  const handleDragStop = useCallback(
    (e, d) => {
      onUpdate(field.id, {
        pixels: {
          ...field.pixels,
          x: d.x,
          y: d.y,
        },
      });
    },
    [field.id, field.pixels, onUpdate]
  );

  // Handle resize stop - update dimensions
  const handleResizeStop = useCallback(
    (e, direction, ref, delta, position) => {
      onUpdate(field.id, {
        pixels: {
          x: position.x,
          y: position.y,
          width: parseInt(ref.style.width, 10),
          height: parseInt(ref.style.height, 10),
        },
      });
    },
    [field.id, onUpdate]
  );

  // Handle field click
  const handleClick = useCallback(
    (e) => {
      e.stopPropagation();
      onSelect(field.id);
    },
    [field.id, onSelect]
  );

  // Calculate dynamic font sizes based on field dimensions
  const getScaledFontSize = (basePercent, min, max) => {
    const size = Math.min(field.pixels.width, field.pixels.height) * basePercent;
    return Math.min(Math.max(size, min), max);
  };

  // Render field content based on type and mode
  const renderFieldContent = () => {
    if (isEditorMode) {
      // Editor mode - show placeholder with scaled text
      const iconSize = getScaledFontSize(0.4, 12, 32);
      const labelSize = getScaledFontSize(0.2, 8, 14);
      return (
        <div className="field-placeholder">
          <span className="field-icon" style={{ fontSize: `${iconSize}px` }}>{config.icon}</span>
          <span className="field-label" style={{ fontSize: `${labelSize}px` }}>{config.label}</span>
        </div>
      );
    }

    // Signing mode - show input based on type
    switch (field.type) {
      case 'signature':
        const signBtnSize = getScaledFontSize(0.2, 10, 16);
        return field.value ? (
          <img src={field.value} alt="Signature" className="field-signature-img" />
        ) : (
          <button
            className="sign-button"
            onClick={() => onValueChange(field.id, 'signature')}
            style={{ fontSize: `${signBtnSize}px`, padding: `${signBtnSize * 0.4}px ${signBtnSize * 0.8}px` }}
          >
            Click to Sign
          </button>
        );

      case 'text':
        // Dynamic font size based on field height (60% of height, min 10px, max 24px)
        const textFontSize = Math.min(Math.max(field.pixels.height * 0.6, 10), 24);
        return (
          <input
            type="text"
            className="field-input"
            placeholder="Enter text..."
            value={field.value || ''}
            onChange={(e) => onValueChange(field.id, e.target.value)}
            onClick={(e) => e.stopPropagation()}
            style={{ fontSize: `${textFontSize}px` }}
          />
        );

      case 'date':
        // Dynamic font size for date field
        const dateFontSize = Math.min(Math.max(field.pixels.height * 0.5, 10), 20);
        return (
          <input
            type="date"
            className="field-input field-date"
            value={field.value || ''}
            onChange={(e) => onValueChange(field.id, e.target.value)}
            onClick={(e) => e.stopPropagation()}
            style={{ fontSize: `${dateFontSize}px` }}
          />
        );

      case 'image':
        const imgBtnSize = getScaledFontSize(0.15, 10, 16);
        return field.value ? (
          <img src={field.value} alt="Uploaded" className="field-image-img" />
        ) : (
          <label
            className="image-upload-label"
            style={{ fontSize: `${imgBtnSize}px`, padding: `${imgBtnSize * 0.4}px ${imgBtnSize * 0.8}px` }}
          >
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (ev) => onValueChange(field.id, ev.target.result);
                  reader.readAsDataURL(file);
                }
              }}
            />
            Upload
          </label>
        );

      case 'radio':
        // Scale checkbox size with field
        const checkboxSize = Math.min(field.pixels.width, field.pixels.height) * 0.8;
        return (
          <input
            type="checkbox"
            className="field-radio"
            checked={field.value === true}
            onChange={(e) => onValueChange(field.id, e.target.checked)}
            style={{ width: `${checkboxSize}px`, height: `${checkboxSize}px` }}
            onClick={(e) => e.stopPropagation()}
          />
        );

      default:
        return <div>{config.label}</div>;
    }
  };

  // In signing mode, fields are not draggable/resizable
  if (!isEditorMode) {
    return (
      <div
        className={`draggable-field signing-mode ${field.type}`}
        style={{
          position: 'absolute',
          left: field.pixels.x,
          top: field.pixels.y,
          width: field.pixels.width,
          height: field.pixels.height,
          border: `2px solid ${config.color}`,
          backgroundColor: config.bgColor,
          borderRadius: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {renderFieldContent()}
      </div>
    );
  }

  // Editor mode - draggable and resizable
  return (
    <Rnd
      size={{
        width: field.pixels.width,
        height: field.pixels.height,
      }}
      position={{
        x: field.pixels.x,
        y: field.pixels.y,
      }}
      onDragStart={(e) => {
        e.stopPropagation();
      }}
      onDrag={(e, d) => {
        e.stopPropagation();
      }}
      onDragStop={(e, d) => {
        e.stopPropagation();
        handleDragStop(e, d);
      }}
      onResizeStop={handleResizeStop}
      minWidth={config.minWidth}
      minHeight={config.minHeight}
      bounds="parent"
      onClick={handleClick}
      className={`draggable-field editor-mode ${field.type} ${isSelected ? 'selected' : ''}`}
      style={{
        border: `2px ${isSelected ? 'solid' : 'dashed'} ${config.color}`,
        backgroundColor: config.bgColor,
        borderRadius: '4px',
        cursor: 'move',
        zIndex: isSelected ? 100 : 1,
      }}
      enableResizing={{
        top: true,
        right: true,
        bottom: true,
        left: true,
        topRight: true,
        bottomRight: true,
        bottomLeft: true,
        topLeft: true,
      }}
      resizeHandleStyles={{
        bottomRight: {
          width: '12px',
          height: '12px',
          right: '-6px',
          bottom: '-6px',
          backgroundColor: config.color,
          borderRadius: '50%',
          cursor: 'se-resize',
        },
      }}
    >
      <div className="field-content" onClick={handleClick}>
        {renderFieldContent()}
        {isSelected && (
          <button
            className="delete-button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(field.id);
            }}
          >
            ×
          </button>
        )}
      </div>
    </Rnd>
  );
};

export { FIELD_CONFIGS };
export default DraggableField;
