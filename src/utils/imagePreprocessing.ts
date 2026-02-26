// Advanced image preprocessing for maximum accuracy

export interface PreprocessingOptions {
  denoise?: boolean;
  sharpen?: boolean;
  contrast?: boolean;
  binarize?: boolean;
  deskew?: boolean;
}

export class ImagePreprocessor {
  // Fast adaptive thresholding using Otsu's method with bias adjustment
  static adaptiveThreshold(imageData: ImageData): ImageData {
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;
    const output = new ImageData(width, height);
    
    // Calculate histogram
    const histogram = new Array(256).fill(0);
    for (let i = 0; i < data.length; i += 4) {
      histogram[data[i]]++;
    }
    
    // Otsu's method for optimal threshold
    const total = width * height;
    let sum = 0;
    for (let i = 0; i < 256; i++) {
      sum += i * histogram[i];
    }
    
    let sumB = 0;
    let wB = 0;
    let wF = 0;
    let maxVariance = 0;
    let threshold = 0;
    
    for (let i = 0; i < 256; i++) {
      wB += histogram[i];
      if (wB === 0) continue;
      
      wF = total - wB;
      if (wF === 0) break;
      
      sumB += i * histogram[i];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const variance = wB * wF * (mB - mF) * (mB - mF);
      
      if (variance > maxVariance) {
        maxVariance = variance;
        threshold = i;
      }
    }
    
    // Apply bias to preserve more text detail
    // Reduce threshold by 10% to keep more dark pixels (text)
    const adjustedThreshold = Math.max(0, threshold - 15);
    
    console.log('  ✓ Threshold calculated', {
      otsuThreshold: threshold,
      adjustedThreshold,
      adjustment: '-15 (preserve text detail)'
    });
    
    // Apply threshold
    for (let i = 0; i < data.length; i += 4) {
      const value = data[i] > adjustedThreshold ? 255 : 0;
      output.data[i] = value;
      output.data[i + 1] = value;
      output.data[i + 2] = value;
      output.data[i + 3] = 255;
    }
    
    return output;
  }
  
  // Fast box blur for denoising (much faster than Gaussian)
  static gaussianBlur(imageData: ImageData, _radius: number = 1): ImageData {
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;
    const output = new ImageData(width, height);
    
    // Simple 3x3 box blur (fast approximation)
    const kernel = [
      [1/9, 1/9, 1/9],
      [1/9, 1/9, 1/9],
      [1/9, 1/9, 1/9]
    ];
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let sum = 0;
        
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const idx = ((y + ky) * width + (x + kx)) * 4;
            sum += data[idx] * kernel[ky + 1][kx + 1];
          }
        }
        
        const idx = (y * width + x) * 4;
        output.data[idx] = sum;
        output.data[idx + 1] = sum;
        output.data[idx + 2] = sum;
        output.data[idx + 3] = 255;
      }
    }
    
    // Copy edges
    for (let x = 0; x < width; x++) {
      const topIdx = x * 4;
      const bottomIdx = ((height - 1) * width + x) * 4;
      output.data[topIdx] = data[topIdx];
      output.data[topIdx + 1] = data[topIdx + 1];
      output.data[topIdx + 2] = data[topIdx + 2];
      output.data[topIdx + 3] = 255;
      output.data[bottomIdx] = data[bottomIdx];
      output.data[bottomIdx + 1] = data[bottomIdx + 1];
      output.data[bottomIdx + 2] = data[bottomIdx + 2];
      output.data[bottomIdx + 3] = 255;
    }
    
    for (let y = 0; y < height; y++) {
      const leftIdx = y * width * 4;
      const rightIdx = (y * width + width - 1) * 4;
      output.data[leftIdx] = data[leftIdx];
      output.data[leftIdx + 1] = data[leftIdx + 1];
      output.data[leftIdx + 2] = data[leftIdx + 2];
      output.data[leftIdx + 3] = 255;
      output.data[rightIdx] = data[rightIdx];
      output.data[rightIdx + 1] = data[rightIdx + 1];
      output.data[rightIdx + 2] = data[rightIdx + 2];
      output.data[rightIdx + 3] = 255;
    }
    
    return output;
  }
  
  // Fast sharpening using simple kernel
  static sharpen(imageData: ImageData): ImageData {
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;
    const output = new ImageData(width, height);
    
    // Simple sharpening kernel
    const kernel = [
      [ 0, -1,  0],
      [-1,  5, -1],
      [ 0, -1,  0]
    ];
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let sum = 0;
        
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const idx = ((y + ky) * width + (x + kx)) * 4;
            sum += data[idx] * kernel[ky + 1][kx + 1];
          }
        }
        
        const idx = (y * width + x) * 4;
        const value = Math.min(255, Math.max(0, sum));
        output.data[idx] = value;
        output.data[idx + 1] = value;
        output.data[idx + 2] = value;
        output.data[idx + 3] = 255;
      }
    }
    
    // Copy edges
    for (let x = 0; x < width; x++) {
      const topIdx = x * 4;
      const bottomIdx = ((height - 1) * width + x) * 4;
      output.data[topIdx] = data[topIdx];
      output.data[topIdx + 1] = data[topIdx + 1];
      output.data[topIdx + 2] = data[topIdx + 2];
      output.data[topIdx + 3] = 255;
      output.data[bottomIdx] = data[bottomIdx];
      output.data[bottomIdx + 1] = data[bottomIdx + 1];
      output.data[bottomIdx + 2] = data[bottomIdx + 2];
      output.data[bottomIdx + 3] = 255;
    }
    
    for (let y = 0; y < height; y++) {
      const leftIdx = y * width * 4;
      const rightIdx = (y * width + width - 1) * 4;
      output.data[leftIdx] = data[leftIdx];
      output.data[leftIdx + 1] = data[leftIdx + 1];
      output.data[leftIdx + 2] = data[leftIdx + 2];
      output.data[leftIdx + 3] = 255;
      output.data[rightIdx] = data[rightIdx];
      output.data[rightIdx + 1] = data[rightIdx + 1];
      output.data[rightIdx + 2] = data[rightIdx + 2];
      output.data[rightIdx + 3] = 255;
    }
    
    return output;
  }
  
  // Contrast enhancement using histogram equalization
  static enhanceContrast(imageData: ImageData): ImageData {
    const data = imageData.data;
    const output = new ImageData(imageData.width, imageData.height);
    
    // Calculate histogram
    const histogram = new Array(256).fill(0);
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      histogram[gray]++;
    }
    
    // Calculate cumulative distribution
    const cdf = new Array(256);
    cdf[0] = histogram[0];
    for (let i = 1; i < 256; i++) {
      cdf[i] = cdf[i - 1] + histogram[i];
    }
    
    // Normalize
    const cdfMin = cdf.find(v => v > 0) || 0;
    const totalPixels = imageData.width * imageData.height;
    
    const lookupTable = new Array(256);
    for (let i = 0; i < 256; i++) {
      lookupTable[i] = Math.round(((cdf[i] - cdfMin) / (totalPixels - cdfMin)) * 255);
    }
    
    // Apply lookup table
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      const enhanced = lookupTable[gray];
      output.data[i] = enhanced;
      output.data[i + 1] = enhanced;
      output.data[i + 2] = enhanced;
      output.data[i + 3] = 255;
    }
    
    return output;
  }
  
  // Full preprocessing pipeline (optimized for maximum accuracy)
  static async preprocess(
    canvas: HTMLCanvasElement,
    options: PreprocessingOptions = {}
  ): Promise<string> {
    const totalStart = performance.now();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Cannot get canvas context');
    
    const width = canvas.width;
    const height = canvas.height;
    const totalPixels = width * height;
    
    console.log('🎨 [PREPROCESSING] Starting pipeline', {
      dimensions: `${width}x${height}`,
      pixels: totalPixels.toLocaleString(),
      options
    });
    
    let imageData = ctx.getImageData(0, 0, width, height);
    
    // Convert to grayscale first
    const grayscaleStart = performance.now();
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    const grayscaleTime = performance.now() - grayscaleStart;
    console.log('  ✓ Grayscale conversion', {
      duration: `${grayscaleTime.toFixed(2)}ms`,
      pixelsPerMs: (totalPixels / grayscaleTime).toFixed(0)
    });

    // Auto-detect and invert if background is darker than text
    const invertStart = performance.now();
    let sumBrightness = 0;
    for (let i = 0; i < data.length; i += 4) {
      sumBrightness += data[i];
    }
    const avgBrightness = sumBrightness / totalPixels;
    
    // Very conservative threshold - only invert if image is VERY dark (< 60)
    // This prevents false inversions on colored backgrounds like light blue, beige, etc.
    if (avgBrightness < 60) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      console.log('  ✓ Auto-inverted colors (dark background detected)', {
        avgBrightness: avgBrightness.toFixed(1),
        duration: `${(performance.now() - invertStart).toFixed(2)}ms`
      });
    } else {
      console.log('  ✓ No inversion needed', {
        avgBrightness: avgBrightness.toFixed(1)
      });
    }
    
    // Apply preprocessing steps
    if (options.denoise !== false) {
      const denoiseStart = performance.now();
      imageData = this.gaussianBlur(imageData, 1);
      const denoiseTime = performance.now() - denoiseStart;
      console.log('  ✓ Denoising (Box Blur)', {
        duration: `${denoiseTime.toFixed(2)}ms`,
        kernel: '3x3',
        pixelsPerMs: (totalPixels / denoiseTime).toFixed(0)
      });
    }
    
    if (options.contrast !== false) {
      const contrastStart = performance.now();
      imageData = this.enhanceContrast(imageData);
      const contrastTime = performance.now() - contrastStart;
      console.log('  ✓ Contrast enhancement (Histogram Equalization)', {
        duration: `${contrastTime.toFixed(2)}ms`,
        method: 'Adaptive histogram',
        pixelsPerMs: (totalPixels / contrastTime).toFixed(0)
      });
    }
    
    if (options.sharpen !== false) {
      const sharpenStart = performance.now();
      imageData = this.sharpen(imageData);
      const sharpenTime = performance.now() - sharpenStart;
      console.log('  ✓ Sharpening', {
        duration: `${sharpenTime.toFixed(2)}ms`,
        kernel: '3x3 Laplacian',
        pixelsPerMs: (totalPixels / sharpenTime).toFixed(0)
      });
    }
    
    if (options.binarize !== false) {
      const binarizeStart = performance.now();
      imageData = this.adaptiveThreshold(imageData);
      const binarizeTime = performance.now() - binarizeStart;
      console.log('  ✓ Binarization (Otsu\'s Method)', {
        duration: `${binarizeTime.toFixed(2)}ms`,
        method: 'Global threshold',
        pixelsPerMs: (totalPixels / binarizeTime).toFixed(0)
      });
    }
    
    ctx.putImageData(imageData, 0, 0);
    const totalTime = performance.now() - totalStart;
    
    console.log('🎨 [PREPROCESSING] Pipeline complete', {
      totalDuration: `${totalTime.toFixed(2)}ms`,
      avgPixelsPerMs: (totalPixels / totalTime).toFixed(0),
      stepsCompleted: [
        'grayscale',
        options.denoise !== false && 'denoise',
        options.contrast !== false && 'contrast',
        options.sharpen !== false && 'sharpen',
        options.binarize !== false && 'binarize'
      ].filter(Boolean).length
    });
    
    return canvas.toDataURL('image/png');
  }
}
