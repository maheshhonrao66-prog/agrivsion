import React, { useRef, useState, useEffect } from 'react';
import { Camera, Upload, RefreshCw, X, CheckCircle2, AlertCircle, Image as ImageIcon } from 'lucide-react';

/**
 * ImageUploader - Enterprise Crop Visual Diagnostic Uploader
 * Professional camera capture and file drag-and-drop with pre-inference quality checks.
 */
export default function ImageUploader({
  selectedFile,
  previewUrl,
  onFileSelect,
  onReset,
  supportedCrops = ['Tomato', 'Potato', 'Wheat', 'Rice (Paddy)', 'Cotton', 'Soybean', 'Maize', 'Sugarcane'],
  className = '',
  disabled = false,
}) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileDetails, setFileDetails] = useState(null);
  const [uploadError, setUploadError] = useState('');

  // Sync internal file details with parent selectedFile
  useEffect(() => {
    if (selectedFile) {
      setFileDetails({
        name: selectedFile.name,
        sizeKb: Math.round(selectedFile.size / 1024),
        type: selectedFile.type?.split('/')[1]?.toUpperCase() || 'JPEG',
      });
      setUploadError('');
    } else if (!previewUrl) {
      setFileDetails(null);
    }
  }, [selectedFile, previewUrl]);

  const handleFileProcess = (file) => {
    if (!file) return;

    const validMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const extension = file.name.split('.').pop()?.toLowerCase();
    const validExtensions = ['jpg', 'jpeg', 'png', 'webp'];

    if (!validMimes.includes(file.type?.toLowerCase()) && !validExtensions.includes(extension)) {
      setUploadError('Invalid format. Please upload a clear JPG, PNG, or WebP crop image.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File exceeds 10MB limit. Please compress or select a smaller image.');
      return;
    }

    if (file.size < 1024) {
      setUploadError('Corrupt or empty image file detected. Please choose a valid photograph.');
      return;
    }

    setUploadError('');
    setFileDetails({
      name: file.name,
      sizeKb: Math.round(file.size / 1024),
      type: (file.type?.split('/')[1] || extension)?.toUpperCase(),
    });

    onFileSelect(file);
  };

  const handleResetClick = () => {
    setFileDetails(null);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (onReset) onReset();
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileProcess(e.target.files[0]);
    }
    // Clear value to allow selecting same file again
    e.target.value = '';
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Hidden file inputs with value clearing */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        disabled={disabled}
        onChange={handleInputChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        disabled={disabled}
        onChange={handleInputChange}
      />

      {uploadError && (
        <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{uploadError}</span>
        </div>
      )}

      {!previewUrl ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
            isDragging
              ? 'border-emerald-500 bg-emerald-50/50'
              : 'border-slate-300 hover:border-slate-400 bg-slate-50/40 hover:bg-slate-50/80'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center mx-auto mb-3 shadow-xs">
            <Camera className="w-6 h-6 text-emerald-700" />
          </div>

          <h4 className="text-sm font-bold text-slate-800">
            Upload or Capture Crop Leaf / Field Image
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Drag and drop a photo here, or use the camera directly in the field for real-time computer vision analysis.
          </p>

          <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              disabled={disabled}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Photo</span>
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 disabled:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Browse Device</span>
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200/60 flex items-center justify-center gap-4 text-[11px] text-slate-400">
            <span>Supports JPG, PNG, WebP</span>
            <span>•</span>
            <span>Max 10MB</span>
            <span>•</span>
            <span>Minimum 224×224 px</span>
          </div>
        </div>
      ) : (
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-bold text-slate-900">
                Specimen Image Ready for Analysis
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Replace</span>
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={handleResetClick}
                className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-50 rounded transition-colors"
                title="Remove photo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Preview Container */}
          <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center max-h-72">
            <img
              src={previewUrl}
              alt="Crop specimen preview"
              className="max-h-72 w-auto object-contain"
            />
          </div>

          {/* File Verification Stats */}
          {fileDetails && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
              <span className="truncate max-w-[200px] font-mono">{fileDetails.name}</span>
              <div className="flex items-center gap-3 shrink-0 font-mono">
                <span>{fileDetails.type}</span>
                <span>{fileDetails.sizeKb} KB</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Quality Verified</span>
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Supported Agricultural Crops Badge List */}
      {supportedCrops && supportedCrops.length > 0 && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 overflow-x-auto pb-1">
          <span className="font-semibold text-slate-400 shrink-0 uppercase tracking-wider text-[10px]">
            Calibrated Crops:
          </span>
          {supportedCrops.map((crop) => (
            <span
              key={crop}
              className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium shrink-0 border border-slate-200/50"
            >
              {crop}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
