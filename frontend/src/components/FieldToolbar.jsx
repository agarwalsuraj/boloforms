import React from 'react';
import { FIELD_CONFIGS } from './DraggableField';

const FieldToolbar = ({ onAddField, disabled }) => {
  const fieldTypes = Object.keys(FIELD_CONFIGS);

  const handleDragStart = (e, type) => {
    e.dataTransfer.setData('fieldType', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <div className="field-toolbar">
      <h3>Form Fields</h3>
      <p className="toolbar-hint">Drag fields onto the PDF</p>

      <div className="field-buttons">
        {fieldTypes.map((type) => {
          const config = FIELD_CONFIGS[type];
          return (
            <div
              key={type}
              className={`field-button ${disabled ? 'disabled' : ''}`}
              draggable={!disabled}
              onDragStart={(e) => handleDragStart(e, type)}
              onClick={() => !disabled && onAddField(type)}
              style={{
                borderColor: config.color,
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <span className="field-button-icon">{config.icon}</span>
              <span className="field-button-label">{config.label}</span>
            </div>
          );
        })}
      </div>

      <div className="toolbar-instructions">
        <h4>Instructions:</h4>
        <ul>
          <li>Drag a field type onto the PDF</li>
          <li>Click a field to select it</li>
          <li>Drag to reposition</li>
          <li>Drag corners to resize</li>
          <li>Press Delete to remove</li>
        </ul>
      </div>
    </div>
  );
};

export default FieldToolbar;
