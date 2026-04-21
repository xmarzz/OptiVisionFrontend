import { createSignal } from 'solid-js';
import './index.css';

const COLOR_HELMET = '#22c55e';
const COLOR_NO_HELMET = '#ef4444';
const CANVAS_SIZE = 416;

function App() {
  const [selectedFile, setSelectedFile] = createSignal(null);
  const [fileName, setFileName] = createSignal('');
  const [statusMsg, setStatusMsg] = createSignal('Awaiting image upload...');
  const [statusType, setStatusType] = createSignal('');
  const [isLoading, setIsLoading] = createSignal(false);
  const [isCanvasVisible, setIsCanvasVisible] = createSignal(false);
  const [needsRun, setNeedsRun] = createSignal(false);

  let canvasRef;
  let fileInputRef;
  let originalImage = null; // store current drawn image

  const processFile = (file) => {
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.jpg') && !lowerName.endsWith('.jpeg') && !lowerName.endsWith('.png')) {
      setStatusMsg('Invalid file type. Please upload a .jpg or .png.');
      setStatusType('error');
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        originalImage = img;
        setIsCanvasVisible(true);
        drawBaseImage();
        setStatusMsg('Image ready. Click Run Inference to process.');
        setStatusType('success');
        setNeedsRun(true);
      }
      img.src = e.target.result;
    }
    reader.readAsDataURL(file);
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (fileInputRef) {
        fileInputRef.files = e.dataTransfer.files;
      }
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const drawBaseImage = () => {
    if (!originalImage || !canvasRef) return;
    const ctx = canvasRef.getContext('2d');
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.drawImage(originalImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  };

  const drawDetections = (detections) => {
    if (!canvasRef) return;
    const ctx = canvasRef.getContext('2d');
    ctx.font = '600 14px Inter, sans-serif';
    ctx.textBaseline = 'top';

    detections.forEach((det) => {
      const isHelmet = det.class === 'Helmet';
      const color = isHelmet ? COLOR_HELMET : COLOR_NO_HELMET;
      const [x_center, y_center, width, height] = det.bbox;

      const x = x_center - (width / 2);
      const y = y_center - (height / 2);

      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.rect(x, y, width, height);
      ctx.stroke();

      const labelText = `${det.class} (${(det.confidence * 100).toFixed(1)}%)`;
      const textMetrics = ctx.measureText(labelText);
      const textWidth = textMetrics.width;
      const paddingX = 8;
      const paddingY = 6;
      const totalTextWidth = textWidth + (paddingX * 2);
      const totalTextHeight = 14 + (paddingY * 2);

      let labelY = y - totalTextHeight;
      if (labelY < 0) {
        labelY = y;
      }

      ctx.fillStyle = color;
      ctx.fillRect(x, labelY, totalTextWidth, totalTextHeight);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(labelText, x + paddingX, labelY + paddingY);
    });
  };

  const runInference = async () => {
    if (!selectedFile()) return;

    setIsLoading(true);
    setNeedsRun(false);
    setStatusMsg('Running OptiVisionEngine model...');
    setStatusType('loading');

    drawBaseImage();

    const formData = new FormData();
    formData.append('image', selectedFile());

    try {
      const response = await fetch('http://localhost:8080/detect', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Backend server returned status ${response.status}. Is the Go API running?`);
      }

      const result = await response.json();
      console.log("Backend response:", result); // Helpful for debugging

      if (result.status === 'success') {
        // Did the backend actually send detection data?
        if (result.data && Array.isArray(result.data)) {
          if (result.total_detections > 0 || result.data.length > 0) {
            const count = result.total_detections || result.data.length;
            setStatusMsg(`Inference complete: Found ${count} object(s)`);
            setStatusType('success');
            drawDetections(result.data);
          } else {
            setStatusMsg('Inference complete: No detections found in image.');
            setStatusType('success');
          }
        } 
        // If the backend sent a placeholder success message but no data (Prototype mode)
        else if (result.message) {
          setStatusMsg(`Server connected: "${result.message}"`);
          setStatusType('success');
        } 
        // Fallback
        else {
          setStatusMsg('Upload successful, but no inference data returned.');
          setStatusType('success');
        }
      } else {
        setStatusMsg(result.error || 'API reported a failure status.');
        setStatusType('error');
      }
    } catch (error) {
      console.error(error);
      setStatusMsg(`Connection error: ${error.message}`);
      setStatusType('error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div class="container">
      <h1>OptiVisionEngine</h1>
      <div class="subtitle">Worker Safety Detection</div>

      <div class="upload-section">
        <div 
          class="file-input-wrapper" 
          id="drop-zone"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragEnter={handleDragOver}
        >
          <input 
            type="file" 
            id="image-upload" 
            accept=".jpg, .jpeg, .png"
            onChange={handleFileSelect}
            ref={fileInputRef}
          />
          <div class="file-icon">📸</div>
          <div class="file-text">Click or drag an image here</div>
          <div class="selected-file-name">{fileName()}</div>
        </div>
        
        <button 
          class={`btn-run ${isLoading() ? 'loading' : ''} ${needsRun() ? 'pulse' : ''}`}
          disabled={!selectedFile() || isLoading()}
          onClick={runInference}
        >
          <div class="spinner"></div>
          <span class="btn-text">Run Inference</span>
        </button>
      </div>

      <div class={`status-text ${
        statusType() === 'loading' ? 'status-loading' : 
        statusType() === 'error' ? 'status-error' : 
        statusType() === 'success' ? 'status-success' : ''
      }`}>
        {statusMsg()}
      </div>

      <div class={`canvas-container ${isCanvasVisible() ? 'visible' : ''}`}>
        <canvas ref={canvasRef} width="416" height="416"></canvas>
      </div>
    </div>
  );
}

export default App;
