import React, { useRef, useState, useEffect } from 'react';
import { Camera, Upload, RefreshCw, X, CheckCircle2, AlertCircle, Image as ImageIcon } from 'lucide-react';
import PhotoCropper from './PhotoCropper';

/**
 * ImageUploader - Enterprise Crop Visual Diagnostic Uploader
 * Professional camera capture and file drag-and-drop with pre-inference quality checks.
 */
export default function ImageUploader({
  selectedFile,
  previewUrl,
  onFileSelect,
  onReset,
  supportedCrops = ['Tomato', 'Potato', 'Rice (Paddy)', 'Wheat', 'Cotton', 'Chilli', 'Maize', 'Bell pepper', 'Grape', 'Apple'],
  // Show the crop step after a photo is chosen (off for whole-field photos such as weed cover).
  enableCrop = true,
  cropHint = 'leaf',
  className = '',
  disabled = false,
}) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileDetails, setFileDetails] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);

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

    // With the crop step the photo is downscaled before upload, so large camera files are fine.
    if (!enableCrop && file.size > 10 * 1024 * 1024) {
      setUploadError('File exceeds 10MB limit. Please compress or select a smaller image.');
      return;
    }

    if (file.size < 1024) {
      setUploadError('Corrupt or empty image file detected. Please choose a valid photograph.');
      return;
    }

    setUploadError('');
    if (enableCrop) {
      setPendingFile(file);
      return;
    }
    acceptFile(file);
  };

  const acceptFile = (file) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    setPendingFile(null);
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
        accept="image/*"
        capture="environment"
        className="hidden"
        disabled={disabled}
        onChange={handleInputChange}
      />

      {uploadError && (
        <div className="flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 rounded-xl text-xs font-medium animate-fade-up">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{uploadError}</span>
        </div>
      )}

      {pendingFile ? (
        <PhotoCropper
          file={pendingFile}
          hint={cropHint}
          onDone={acceptFile}
          onCancel={() => setPendingFile(null)}
        />
      ) : !previewUrl ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative overflow-hidden border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition-all duration-200 ${
            isDragging
              ? 'border-forest-500 bg-forest-50/70 dark:bg-forest-950/40 scale-[1.01]'
              : 'border-slate-300 dark:border-slate-700 hover:border-forest-400 dark:hover:border-forest-700 bg-gradient-to-b from-white to-sage-50/60 dark:from-slate-900 dark:to-slate-900 hover:to-forest-50/60'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-forest-100 to-sage-100 dark:from-forest-900/70 dark:to-forest-950 ring-1 ring-forest-200 dark:ring-forest-800 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Camera className="w-7 h-7 text-forest-700 dark:text-forest-300" />
          </div>

          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            Upload or take a photo
          </h4>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm mx-auto">
            Drag a photo here, or use your phone camera in the field. A clear, close, well-lit photo gives the best result.
          </p>

          <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              disabled={disabled}
              onClick={() => cameraInputRef.current?.click()}
              className="btn-primary"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Photo</span>
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary"
            >
              <Upload className="w-4 h-4" />
              <span>Browse Device</span>
            </button>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-center gap-x-4 gap-y-1 flex-wrap text-[11px] text-slate-400">
            <span>Supports JPG, PNG, WebP</span>
            <span>•</span>
            <span>Max 10MB</span>
            <span>•</span>
            <span>Minimum 224×224 px</span>
          </div>
        </div>
      ) : (
        <div className="p-4 surface space-y-3 animate-fade-up">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Photo ready to analyse
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 disabled:opacity-50 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors"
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
          <div className="relative rounded-xl overflow-hidden ring-1 ring-slate-200 dark:ring-slate-800 bg-slate-950 flex items-center justify-center max-h-80">
            <img
              src={previewUrl}
              alt="Crop specimen preview"
              className="max-h-80 w-auto object-contain"
            />
          </div>

          {/* File Verification Stats */}
          {fileDetails && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800">
              <span className="truncate max-w-[200px] font-mono">{fileDetails.name}</span>
              <div className="flex items-center gap-3 shrink-0 font-mono">
                <span>{fileDetails.type}</span>
                <span>{fileDetails.sizeKb} KB</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Ready</span>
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
            Supported crops:
          </span>
          {supportedCrops.map((crop) => (
            <span
              key={crop}
              className="px-2 py-0.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full text-[10px] font-medium shrink-0 border border-slate-200 dark:border-slate-700"
            >
              {crop}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
