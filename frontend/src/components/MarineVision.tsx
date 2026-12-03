"use client";

import { useRef, useState } from "react";
import {
  Upload,
  Image as ImageIcon,
  ScanEye,
  Activity,
  Palette,
  Sun,
  Contrast,
  Trash2,
  FileImage,
  Waves,
  Info,
} from "lucide-react";

type Analysis = {
  width: number;
  height: number;
  brightness: number;
  contrast: number;
  sharpness: number;
  blueRatio: number;
  cyanRatio: number;
  warmRatio: number;
  redMean: number;
  greenMean: number;
  blueMean: number;
  histogram: number[];
};

export default function MarineVision() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function reset() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl("");
    setFileName("");
    setFileSize(0);
    setAnalysis(null);
    setError("");
    setLoading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function analyzeImage(file: File) {
    setError("");

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Supported formats: JPG, PNG and WebP.");
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setError("Image size must be below 15 MB.");
      return;
    }

    reset();
    setLoading(true);

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setFileName(file.name);
    setFileSize(file.size);

    const image = new window.Image();

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const maxDimension = 600;
        const scale = Math.min(
          1,
          maxDimension / Math.max(image.width, image.height)
        );

        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));

        const context = canvas.getContext("2d");

        if (!context) {
          throw new Error("Canvas processing is unavailable.");
        }

        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const pixels = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        ).data;

        const totalPixels = canvas.width * canvas.height;

        let brightnessSum = 0;
        let brightnessSquaredSum = 0;
        let redSum = 0;
        let greenSum = 0;
        let blueSum = 0;

        let bluePixels = 0;
        let cyanPixels = 0;
        let warmPixels = 0;

        const histogram = Array(32).fill(0);
        const grayscale = new Float32Array(totalPixels);

        for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];

          const brightness =
            0.299 * r + 0.587 * g + 0.114 * b;

          grayscale[p] = brightness;

          brightnessSum += brightness;
          brightnessSquaredSum += brightness * brightness;

          redSum += r;
          greenSum += g;
          blueSum += b;

          histogram[Math.min(31, Math.floor(brightness / 8))]++;

          if (b > r * 1.15 && b > g * 0.9) bluePixels++;

          if (g > r * 1.05 && b > r * 1.05 && g > 80 && b > 80) {
            cyanPixels++;
          }

          if (r > b * 1.15 && r > g * 1.05) warmPixels++;
        }

        const meanBrightness = brightnessSum / totalPixels;

        const contrast = Math.sqrt(
          Math.max(
            0,
            brightnessSquaredSum / totalPixels -
              meanBrightness * meanBrightness
          )
        );

        // Basic Laplacian-variance sharpness estimate.
        // This is a visual indicator, not a certified quality metric.
        let laplacianSum = 0;
        let laplacianSquaredSum = 0;
        let sampleCount = 0;

        for (let y = 1; y < canvas.height - 1; y += 2) {
          for (let x = 1; x < canvas.width - 1; x += 2) {
            const i = y * canvas.width + x;

            const laplacian =
              grayscale[i - 1] +
              grayscale[i + 1] +
              grayscale[i - canvas.width] +
              grayscale[i + canvas.width] -
              4 * grayscale[i];

            laplacianSum += laplacian;
            laplacianSquaredSum += laplacian * laplacian;
            sampleCount++;
          }
        }

        const sharpness =
          sampleCount > 0
            ? Math.max(
                0,
                laplacianSquaredSum / sampleCount -
                  Math.pow(laplacianSum / sampleCount, 2)
              )
            : 0;

        setAnalysis({
          width: image.width,
          height: image.height,
          brightness: meanBrightness,
          contrast,
          sharpness,
          blueRatio: (bluePixels / totalPixels) * 100,
          cyanRatio: (cyanPixels / totalPixels) * 100,
          warmRatio: (warmPixels / totalPixels) * 100,
          redMean: redSum / totalPixels,
          greenMean: greenSum / totalPixels,
          blueMean: blueSum / totalPixels,
          histogram,
        });
      } catch {
        setError("Unable to analyze this image. Try another image.");
      } finally {
        setLoading(false);
      }
    };

    image.onerror = () => {
      setLoading(false);
      setError("Image could not be loaded.");
    };

    image.src = url;
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];
    if (file) analyzeImage(file);
  }

  const brightnessLabel = analysis
    ? analysis.brightness < 70
      ? "Low illumination"
      : analysis.brightness < 180
      ? "Moderate illumination"
      : "High illumination"
    : "";

  const sharpnessLabel = analysis
    ? analysis.sharpness < 30
      ? "Lower edge detail"
      : analysis.sharpness < 150
      ? "Moderate edge detail"
      : "Higher edge detail"
    : "";

  const formatSize = (bytes: number) =>
    bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

  return (
    <section className="mv-panel">
      <div className="mv-header">
        <div className="mv-heading-icon">
          <ScanEye size={22} />
        </div>
        <div>
          <div className="mv-kicker">COMPUTER VISION LAB</div>
          <h2>Marine Vision</h2>
          <p>Visual image analysis and environmental color inspection</p>
        </div>
        <span className="mv-badge">IMAGE ANALYSIS</span>
      </div>

      <div className="mv-intro">
        Analyze image brightness, color distribution, contrast and visual
        sharpness using browser-based pixel processing.
      </div>

      {!imageUrl && (
        <div
          className={`mv-upload-zone ${dragging ? "mv-dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              inputRef.current?.click();
            }
          }}
        >
          <div className="mv-upload-icon">
            <Upload size={28} />
          </div>
          <h3>Upload an image for analysis</h3>
          <p>Drag and drop an image here or browse your device</p>
          <span className="mv-upload-button">Choose Image</span>
          <small>JPG · PNG · WebP · Maximum 15 MB</small>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) analyzeImage(file);
        }}
      />

      {error && <div className="mv-error">{error}</div>}

      {imageUrl && (
        <div className="mv-workspace">
          <div className="mv-image-card">
            <div className="mv-image-top">
              <div className="mv-file-info">
                <FileImage size={17} />
                <span title={fileName}>{fileName}</span>
              </div>
              <button className="mv-remove" onClick={reset} title="Remove image">
                <Trash2 size={17} />
              </button>
            </div>

            <div className="mv-preview">
              <img src={imageUrl} alt="Uploaded image preview" />
            </div>

            <div className="mv-image-meta">
              <span>{formatSize(fileSize)}</span>
              {analysis && (
                <span>
                  {analysis.width} × {analysis.height} px
                </span>
              )}
            </div>
          </div>

          {loading && (
            <div className="mv-processing">
              <Activity size={18} />
              Processing image pixels...
            </div>
          )}

          {analysis && (
            <>
              <div className="mv-results-heading">
                <div>
                  <div className="mv-kicker">ANALYSIS RESULTS</div>
                  <h3>Image characteristics</h3>
                </div>
                <span className="mv-complete">ANALYSIS COMPLETE</span>
              </div>

              <div className="mv-metric-grid">
                <div className="mv-metric">
                  <div className="mv-metric-icon">
                    <Sun size={18} />
                  </div>
                  <span>Brightness</span>
                  <strong>{analysis.brightness.toFixed(1)}<small>/255</small></strong>
                  <p>{brightnessLabel}</p>
                </div>

                <div className="mv-metric">
                  <div className="mv-metric-icon">
                    <Contrast size={18} />
                  </div>
                  <span>Contrast</span>
                  <strong>{analysis.contrast.toFixed(1)}</strong>
                  <p>Pixel intensity variation</p>
                </div>

                <div className="mv-metric">
                  <div className="mv-metric-icon">
                    <ScanEye size={18} />
                  </div>
                  <span>Sharpness estimate</span>
                  <strong>{analysis.sharpness.toFixed(1)}</strong>
                  <p>{sharpnessLabel}</p>
                </div>

                <div className="mv-metric">
                  <div className="mv-metric-icon">
                    <Palette size={18} />
                  </div>
                  <span>Blue-dominant pixels</span>
                  <strong>{analysis.blueRatio.toFixed(1)}<small>%</small></strong>
                  <p>Color classification</p>
                </div>
              </div>

              <div className="mv-analysis-grid">
                <div className="mv-analysis-card">
                  <div className="mv-card-heading">
                    <Palette size={18} />
                    <h4>Color distribution</h4>
                  </div>

                  <div className="mv-color-row">
                    <span>Blue-dominant</span>
                    <strong>{analysis.blueRatio.toFixed(1)}%</strong>
                  </div>
                  <div className="mv-color-track">
                    <div
                      className="mv-color-fill blue"
                      style={{ width: `${analysis.blueRatio}%` }}
                    />
                  </div>

                  <div className="mv-color-row">
                    <span>Cyan / teal-like</span>
                    <strong>{analysis.cyanRatio.toFixed(1)}%</strong>
                  </div>
                  <div className="mv-color-track">
                    <div
                      className="mv-color-fill cyan"
                      style={{ width: `${analysis.cyanRatio}%` }}
                    />
                  </div>

                  <div className="mv-color-row">
                    <span>Warm / red-dominant</span>
                    <strong>{analysis.warmRatio.toFixed(1)}%</strong>
                  </div>
                  <div className="mv-color-track">
                    <div
                      className="mv-color-fill warm"
                      style={{ width: `${analysis.warmRatio}%` }}
                    />
                  </div>

                  <p className="mv-note">
                    Color groups are basic RGB heuristics, not identification of
                    ocean, water or marine objects.
                  </p>
                </div>

                <div className="mv-analysis-card">
                  <div className="mv-card-heading">
                    <Activity size={18} />
                    <h4>RGB channel means</h4>
                  </div>

                  <div className="mv-rgb-row">
                    <span className="mv-rgb-label red">R</span>
                    <div className="mv-rgb-track">
                      <div
                        className="mv-rgb-fill red"
                        style={{ width: `${(analysis.redMean / 255) * 100}%` }}
                      />
                    </div>
                    <strong>{analysis.redMean.toFixed(1)}</strong>
                  </div>

                  <div className="mv-rgb-row">
                    <span className="mv-rgb-label green">G</span>
                    <div className="mv-rgb-track">
                      <div
                        className="mv-rgb-fill green"
                        style={{ width: `${(analysis.greenMean / 255) * 100}%` }}
                      />
                    </div>
                    <strong>{analysis.greenMean.toFixed(1)}</strong>
                  </div>

                  <div className="mv-rgb-row">
                    <span className="mv-rgb-label blue">B</span>
                    <div className="mv-rgb-track">
                      <div
                        className="mv-rgb-fill blue"
                        style={{ width: `${(analysis.blueMean / 255) * 100}%` }}
                      />
                    </div>
                    <strong>{analysis.blueMean.toFixed(1)}</strong>
                  </div>

                  <p className="mv-note">
                    Channel values range from 0 to 255.
                  </p>
                </div>
              </div>

              <div className="mv-analysis-card mv-histogram-card">
                <div className="mv-card-heading">
                  <Activity size={18} />
                  <h4>Brightness histogram</h4>
                </div>

                <div className="mv-histogram">
                  {analysis.histogram.map((value, index) => {
                    const max = Math.max(...analysis.histogram, 1);
                    const height = (value / max) * 100;

                    return (
                      <div
                        key={index}
                        className="mv-histogram-bar"
                        title={`Intensity ${index * 8}–${index * 8 + 7}: ${value} pixels`}
                        style={{ height: `${Math.max(height, 1)}%` }}
                      />
                    );
                  })}
                </div>

                <div className="mv-histogram-labels">
                  <span>Dark · 0</span>
                  <span>Midtones</span>
                  <span>Bright · 255</span>
                </div>
              </div>

              <div className="mv-limitations">
                <Info size={18} />
                <div>
                  <strong>Analysis limitations</strong>
                  <p>
                    This module performs basic image-processing calculations only.
                    It does not use a trained vision model and cannot reliably
                    determine wave height, sea state, weather, marine hazards,
                    water depth or safety from an image. Results depend on image
                    quality, lighting and camera settings.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}