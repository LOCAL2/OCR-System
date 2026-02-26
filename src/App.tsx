import { useState, useRef, useEffect } from 'react';
import Tesseract, { createWorker, createScheduler } from 'tesseract.js';
import { PDFProcessor } from './utils/pdfProcessor';
import { ImagePreprocessor } from './utils/imagePreprocessing';

// Suppress Tesseract warnings
const originalWarn = console.warn;
console.warn = (...args: any[]) => {
  const message = args[0]?.toString() || '';
  // Filter out known Tesseract parameter warnings
  if (
    message.includes('Parameter not found:') ||
    message.includes('segsearch_max_futile_classifications') ||
    message.includes('language_model_ngram') ||
    message.includes('chop_enable')
  ) {
    return;
  }
  originalWarn.apply(console, args);
};

// Performance logger utility
const perfLog = {
  start: (label: string) => {
    const timestamp = performance.now();
    console.log(`[START] ${label}`);
    return timestamp;
  },
  end: (label: string, startTime: number) => {
    const duration = performance.now() - startTime;
    console.log(`[END] ${label} - Duration: ${duration.toFixed(2)}ms (${(duration / 1000).toFixed(2)}s)`);
    return duration;
  },
  log: (label: string, data: any) => {
    console.log(`[DATA] ${label}:`, data);
  }
};

function App() {
  const [image, setImage] = useState<string | null>(null);
  const [text, setText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [isPdfMode, setIsPdfMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Tesseract.Worker | null>(null);
  const schedulerRef = useRef<Tesseract.Scheduler | null>(null);
  const timingsRef = useRef<{ [key: string]: number }>({});

  // Initialize worker once on mount
  useEffect(() => {
    const initWorker = async () => {
      const initStart = perfLog.start('Worker Initialization');
      
      try {
        const workerCreateStart = perfLog.start('Create Worker & Scheduler');
        
        // Create scheduler with both languages
        const scheduler = createScheduler();
        const worker = await createWorker('eng+tha', 1, {
          logger: (m: { status: string; progress: number }) => {
            const statusMsg = m.status;
            
            if (statusMsg === 'loading tesseract core' || 
                statusMsg === 'initializing tesseract' ||
                statusMsg === 'loading language traineddata') {
              setProgress(Math.round(m.progress * 100));
              perfLog.log(`Init: ${statusMsg}`, { progress: `${(m.progress * 100).toFixed(1)}%` });
            }
          },
        });
        
        await scheduler.addWorker(worker);
        
        perfLog.end('Create Worker & Scheduler', workerCreateStart);
        
        workerRef.current = worker;
        schedulerRef.current = scheduler;
        setIsReady(true);
        setProgress(0);
        
        const totalTime = perfLog.end('Worker Initialization', initStart);
        timingsRef.current.workerInit = totalTime;
        
        perfLog.log('Worker Ready', {
          totalInitTime: `${(totalTime / 1000).toFixed(2)}s`,
          languages: 'eng+tha (English & Thai)',
          note: 'Cached in IndexedDB'
        });
      } catch (error) {
        console.error('❌ Worker initialization failed:', error);
      }
    };

    initWorker();

    // Add paste event listener
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          e.preventDefault();
          const blob = items[i].getAsFile();
          if (blob) {
            perfLog.log('Paste Image', {
              size: `${(blob.size / 1024).toFixed(2)} KB`,
              type: blob.type
            });

            // Handle PDF files
            if (blob.type === 'application/pdf') {
              try {
                setIsProcessing(true);
                setProgress(0);
                perfLog.log('PDF Processing', 'Converting PDF to images...');
                
                const pages = await PDFProcessor.convertPDFToImages(blob, 1.2, (progress, current, total) => {
                  setProgress(progress);
                  perfLog.log('PDF Progress', `Page ${current}/${total} (${progress}%)`);
                });
                
                perfLog.log('PDF Converted', {
                  totalPages: pages.length,
                  dimensions: `${pages[0]?.width}x${pages[0]?.height}`
                });
                
                setPdfPages(pages.map(p => p.image));
                setIsPdfMode(true);
                setCurrentPage(0);
                setImage(pages[0]?.image || null);
                setText('');
                setIsProcessing(false);
                setProgress(0);
              } catch (error) {
                console.error('PDF processing error:', error);
                alert('ไม่สามารถประมวลผล PDF ได้ กรุณาลองใหม่อีกครั้ง');
                setIsProcessing(false);
                setProgress(0);
              }
              return;
            }

            // Handle regular images
            setIsPdfMode(false);
            setPdfPages([]);
            setCurrentPage(0);

            const reader = new FileReader();
            reader.onload = () => {
              setImage(reader.result as string);
              setText('');
              perfLog.log('Paste Complete', 'Image loaded from clipboard');
            };
            reader.readAsDataURL(blob);
          }
          break;
        }
      }
    };

    document.addEventListener('paste', handlePaste);

    return () => {
      document.removeEventListener('paste', handlePaste);
      if (schedulerRef.current) {
        perfLog.log('Cleanup', 'Terminating scheduler');
        schedulerRef.current.terminate();
      }
    };
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadStart = perfLog.start('Image Upload');
    const file = e.target.files?.[0];
    
    if (file) {
      perfLog.log('File Info', {
        name: file.name,
        size: `${(file.size / 1024).toFixed(2)} KB`,
        type: file.type
      });
      
      // Handle PDF files
      if (file.type === 'application/pdf') {
        try {
          setIsProcessing(true);
          setProgress(0);
          perfLog.log('PDF Processing', 'Converting PDF to images...');
          
          const pages = await PDFProcessor.convertPDFToImages(file, 1.2, (progress, current, total) => {
            setProgress(progress);
            perfLog.log('PDF Progress', `Page ${current}/${total} (${progress}%)`);
          });
          
          perfLog.log('PDF Converted', {
            totalPages: pages.length,
            dimensions: `${pages[0]?.width}x${pages[0]?.height}`
          });
          
          setPdfPages(pages.map(p => p.image));
          setIsPdfMode(true);
          setCurrentPage(0);
          setImage(pages[0]?.image || null);
          setText('');
          setIsProcessing(false);
          setProgress(0);
          perfLog.end('Image Upload', uploadStart);
        } catch (error) {
          console.error('PDF processing error:', error);
          alert('ไม่สามารถประมวลผล PDF ได้ กรุณาลองใหม่อีกครั้ง');
          setIsProcessing(false);
          setProgress(0);
        }
        return;
      }
      
      // Handle regular images
      setIsPdfMode(false);
      setPdfPages([]);
      setCurrentPage(0);
      
      const readerStart = perfLog.start('FileReader');
      const reader = new FileReader();
      reader.onload = () => {
        perfLog.end('FileReader', readerStart);
        setImage(reader.result as string);
        setText('');
        perfLog.end('Image Upload', uploadStart);
        
        // Log image dimensions
        const img = new Image();
        img.onload = () => {
          perfLog.log('Image Dimensions', {
            width: img.width,
            height: img.height,
            pixels: img.width * img.height,
            aspectRatio: (img.width / img.height).toFixed(2)
          });
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropStart = perfLog.start('Drag & Drop');
    const file = e.dataTransfer.files[0];
    
    if (file) {
      // Handle PDF files
      if (file.type === 'application/pdf') {
        try {
          setIsProcessing(true);
          setProgress(0);
          perfLog.log('PDF Processing', 'Converting PDF to images...');
          
          const pages = await PDFProcessor.convertPDFToImages(file, 1.2, (progress, current, total) => {
            setProgress(progress);
            perfLog.log('PDF Progress', `Page ${current}/${total} (${progress}%)`);
          });
          
          perfLog.log('PDF Converted', {
            totalPages: pages.length,
            dimensions: `${pages[0]?.width}x${pages[0]?.height}`
          });
          
          setPdfPages(pages.map(p => p.image));
          setIsPdfMode(true);
          setCurrentPage(0);
          setImage(pages[0]?.image || null);
          setText('');
          setIsProcessing(false);
          setProgress(0);
          perfLog.end('Drag & Drop', dropStart);
        } catch (error) {
          console.error('PDF processing error:', error);
          alert('ไม่สามารถประมวลผล PDF ได้ กรุณาลองใหม่อีกครั้ง');
          setIsProcessing(false);
          setProgress(0);
        }
        return;
      }
      
      // Handle regular images
      if (file.type.startsWith('image/')) {
        setIsPdfMode(false);
        setPdfPages([]);
        setCurrentPage(0);
        
        perfLog.log('Dropped File Info', {
          name: file.name,
          size: `${(file.size / 1024).toFixed(2)} KB`,
          type: file.type
        });
        
        const reader = new FileReader();
        reader.onload = () => {
          setImage(reader.result as string);
          setText('');
          perfLog.end('Drag & Drop', dropStart);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const processImage = async () => {
      if (!image || !schedulerRef.current) return;

      const processStart = perfLog.start('🚀 OCR Processing Pipeline');
      setIsProcessing(true);
      setProgress(0);
      setText('');

      try {
        // ============ PHASE 1: PRE-PROCESSING ============
        const preProcessStart = perfLog.start('📸 Pre-processing Phase');
        
        perfLog.log('📊 Input Image Analysis', {
          dataUrlLength: image.length,
          estimatedSize: `${(image.length / 1024).toFixed(2)} KB`,
          format: image.substring(5, image.indexOf(';'))
        });

        // Optimize image size for faster processing
        const optimizedImage = await optimizeImage(image);
        const preProcessTime = perfLog.end('📸 Pre-processing Phase', preProcessStart);
        
        perfLog.log('✨ Pre-processing Results', {
          duration: `${(preProcessTime / 1000).toFixed(2)}s`,
          outputSize: `${(optimizedImage.length / 1024).toFixed(2)} KB`,
          compressionRatio: `${((image.length / optimizedImage.length) * 100).toFixed(1)}%`
        });

        // ============ PHASE 2: OCR RECOGNITION ============
        const recognizeStart = perfLog.start('🔍 Tesseract Recognition Phase');
        
        perfLog.log('⚙️ OCR Configuration', {
          languages: 'eng+tha',
          engine: 'Tesseract.js v7.0.0',
          mode: 'LSTM Neural Network',
          worker: 'WebAssembly + SIMD'
        });
        
        // Simulate smooth progress
        const progressInterval = setInterval(() => {
          setProgress((prev) => {
            if (prev >= 90) return prev;
            return prev + 3;
          });
        }, 200);
        
        const result = await schedulerRef.current.addJob('recognize', optimizedImage);
        
        clearInterval(progressInterval);
        setProgress(100);
        const recognizeTime = perfLog.end('🔍 Tesseract Recognition Phase', recognizeStart);

        timingsRef.current.lastRecognition = recognizeTime;

        // ============ PHASE 3: POST-PROCESSING & ANALYSIS ============
        const postProcessStart = perfLog.start('📝 Post-processing & Analysis');
        const extractedText = result.data.text;
        const pageData = result.data as any;

        // Detailed OCR results
        perfLog.log('📄 OCR Output Details', {
          textLength: extractedText.length,
          confidence: `${result.data.confidence.toFixed(2)}%`,
          blocks: pageData.blocks?.length || 0,
          paragraphs: pageData.paragraphs?.length || 0,
          lines: pageData.lines?.length || 0,
          words: pageData.words?.length || 0,
          symbols: pageData.symbols?.length || 0
        });

        // Word-level analysis
        const wordsCount = pageData.words?.length || extractedText.split(/\s+/).filter((w: string) => w.length > 0).length;
        const avgWordLength = extractedText.length / Math.max(wordsCount, 1);
        
        perfLog.log('📊 Text Statistics', {
          totalWords: wordsCount,
          totalCharacters: extractedText.length,
          avgWordLength: avgWordLength.toFixed(2),
          uniqueWords: new Set(extractedText.toLowerCase().split(/\s+/)).size,
          whitespaceRatio: `${((extractedText.split(/\s/).length - 1) / extractedText.length * 100).toFixed(1)}%`
        });

        // Performance metrics
        perfLog.log('⚡ Performance Metrics', {
          charactersPerSecond: (extractedText.length / (recognizeTime / 1000)).toFixed(2),
          wordsPerSecond: (wordsCount / (recognizeTime / 1000)).toFixed(2),
          pixelsProcessed: 'calculated in optimization',
          throughput: `${((optimizedImage.length / 1024) / (recognizeTime / 1000)).toFixed(2)} KB/s`
        });

        // Confidence analysis per word
        if (pageData.words && pageData.words.length > 0) {
          const confidences = pageData.words.map((w: any) => w.confidence);
          const avgConfidence = confidences.reduce((a: number, b: number) => a + b, 0) / confidences.length;
          const minConfidence = Math.min(...confidences);
          const maxConfidence = Math.max(...confidences);
          
          perfLog.log('🎯 Confidence Analysis', {
            overall: `${result.data.confidence.toFixed(2)}%`,
            average: `${avgConfidence.toFixed(2)}%`,
            min: `${minConfidence.toFixed(2)}%`,
            max: `${maxConfidence.toFixed(2)}%`,
            stdDev: `${Math.sqrt(confidences.reduce((sum: number, c: number) => sum + Math.pow(c - avgConfidence, 2), 0) / confidences.length).toFixed(2)}%`,
            lowConfidenceWords: confidences.filter((c: number) => c < 60).length
          });
        }

        // Language detection
        const hasEnglish = /[a-zA-Z]/.test(extractedText);
        const hasThai = /[\u0E00-\u0E7F]/.test(extractedText);
        const hasNumbers = /[0-9]/.test(extractedText);
        
        perfLog.log('🌐 Language Detection', {
          english: hasEnglish,
          thai: hasThai,
          numbers: hasNumbers,
          primaryLanguage: hasThai && hasEnglish ? 'Mixed' : hasThai ? 'Thai' : hasEnglish ? 'English' : 'Unknown'
        });

        const confidence = result.data.confidence;
        const hasMinimalText = extractedText.trim().length > 5;
        const hasValidWords = wordsCount > 3;
        
        // Quality validation
        perfLog.log('✅ Quality Validation', {
          hasMinimalText,
          hasValidWords,
          meetsConfidenceThreshold: confidence >= 60,
          passed: hasMinimalText && confidence >= 60 && hasValidWords
        });
        
        // More strict validation
        if (!hasMinimalText || confidence < 60 || !hasValidWords) {
          setText(extractedText || ' '); 
          perfLog.log('⚠️ Quality Warning', { 
            reason: !hasMinimalText ? 'No text found' : !hasValidWords ? 'Too few words' : 'Low confidence',
            confidence: `${confidence.toFixed(1)}%`,
            textLength: extractedText.length,
            words: wordsCount,
            recommendation: 'Try: better lighting, higher resolution, clearer text, or enable advanced preprocessing'
          });
        } else {
          setText(extractedText);
        }
        
        const postProcessTime = perfLog.end('📝 Post-processing & Analysis', postProcessStart);

        // ============ FINAL SUMMARY ============
        const totalTime = perfLog.end('🚀 OCR Processing Pipeline', processStart);

        const qualityEmoji = confidence >= 90 ? '🌟' : confidence >= 80 ? '✅' : confidence >= 60 ? '⚠️' : '❌';
        
        perfLog.log('🏆 Final Results', {
          quality: qualityEmoji,
          confidence: `${confidence.toFixed(2)}%`,
          textExtracted: `${extractedText.length} chars, ${wordsCount} words`,
          totalTime: `${(totalTime / 1000).toFixed(2)}s`,
          breakdown: {
            preprocessing: `${(preProcessTime / 1000).toFixed(2)}s (${((preProcessTime / totalTime) * 100).toFixed(1)}%)`,
            recognition: `${(recognizeTime / 1000).toFixed(2)}s (${((recognizeTime / totalTime) * 100).toFixed(1)}%)`,
            postprocessing: `${(postProcessTime / 1000).toFixed(2)}s (${((postProcessTime / totalTime) * 100).toFixed(1)}%)`
          }
        });

        perfLog.log('📈 Optimization Opportunities', {
          preprocessingOverhead: preProcessTime > recognizeTime ? '⚠️ High - Consider disabling advanced preprocessing' : '✅ Acceptable',
          recognitionSpeed: recognizeTime < 3000 ? '✅ Fast' : recognizeTime < 10000 ? '⚠️ Moderate' : '❌ Slow - Try smaller image',
          overallEfficiency: `${((recognizeTime / totalTime) * 100).toFixed(1)}%`,
          recommendation: preProcessTime > recognizeTime * 2 ? 
            'Disable advanced preprocessing for speed' : 
            confidence < 85 ? 'Enable advanced preprocessing for accuracy' : 'Current settings optimal'
        });

        // Store detailed metrics
        timingsRef.current = {
          ...timingsRef.current,
          lastTotal: totalTime,
          lastPreprocess: preProcessTime,
          lastRecognition: recognizeTime,
          lastPostprocess: postProcessTime,
          lastConfidence: confidence,
          lastWords: wordsCount,
          lastChars: extractedText.length
        };

      } catch (error) {
        console.error('❌ OCR Error:', error);
        setText('เกิดข้อผิดพลาดในการประมวลผล กรุณาลองใหม่อีกครั้ง');
        perfLog.end('🚀 OCR Processing Pipeline (Failed)', processStart);
      } finally {
        setIsProcessing(false);
        setProgress(0);
      }
    };
  const optimizeImage = async (imageData: string): Promise<string> => {
          return new Promise(async (resolve) => {
            const optimizeStart = performance.now();
            const img = new Image();
            
            img.onload = async () => {
              const loadTime = performance.now() - optimizeStart;
              
              perfLog.log('🖼️ Original Image Info', {
                width: img.width,
                height: img.height,
                totalPixels: (img.width * img.height).toLocaleString(),
                aspectRatio: (img.width / img.height).toFixed(3),
                megapixels: ((img.width * img.height) / 1000000).toFixed(2),
                loadTime: `${loadTime.toFixed(2)}ms`
              });
              
              // Optimal size for accuracy vs speed
              const maxWidth = 3000;
              const maxHeight = 3000;

              let width = img.width;
              let height = img.height;

              // Calculate new dimensions maintaining aspect ratio
              const scale = Math.min(maxWidth / width, maxHeight / height, 1);
              const needsResize = scale < 1;
              
              width = Math.round(width * scale);
              height = Math.round(height * scale);

              perfLog.log('🔧 Resize Strategy', {
                targetMaxDimension: `${maxWidth}x${maxHeight}`,
                needsResize,
                scaleFactor: scale.toFixed(3),
                newDimensions: `${width}x${height}`,
                newPixels: (width * height).toLocaleString(),
                pixelReduction: needsResize ? `${(((img.width * img.height - width * height) / (img.width * img.height)) * 100).toFixed(1)}%` : '0%'
              });

              // Create canvas
              const canvasStart = performance.now();
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });

              if (ctx) {
                // White background
                ctx.fillStyle = 'white';
                ctx.fillRect(0, 0, width, height);

                // Use best image smoothing
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);
                
                const canvasTime = performance.now() - canvasStart;
                
                perfLog.log('🎨 Canvas Operations', {
                  duration: `${canvasTime.toFixed(2)}ms`,
                  smoothing: 'high quality',
                  background: 'white',
                  alphaChannel: 'disabled'
                });

                // Analyze image quality to decide preprocessing
                const analyzeStart = performance.now();
                const imgData = ctx.getImageData(0, 0, width, height);
                const data = imgData.data;
                
                // Calculate image statistics
                let sumBrightness = 0;
                let sumContrast = 0;
                let prevGray = 0;
                let colorVariance = 0;
                
                for (let i = 0; i < data.length; i += 4) {
                  const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
                  sumBrightness += gray;
                  if (i > 0) {
                    sumContrast += Math.abs(gray - prevGray);
                  }
                  // Check color variance (if image has colors, not just grayscale)
                  const r = data[i], g = data[i + 1], b = data[i + 2];
                  colorVariance += Math.abs(r - g) + Math.abs(g - b) + Math.abs(b - r);
                  prevGray = gray;
                }
                
                const avgBrightness = sumBrightness / (width * height);
                const avgContrast = sumContrast / (width * height);
                const avgColorVariance = colorVariance / (width * height * 3);
                
                // Calculate noise level (variance in small regions)
                let noiseLevel = 0;
                const sampleSize = Math.min(100, Math.floor(width / 10));
                for (let y = 0; y < height - 1; y += sampleSize) {
                  for (let x = 0; x < width - 1; x += sampleSize) {
                    const idx1 = (y * width + x) * 4;
                    const idx2 = (y * width + x + 1) * 4;
                    const gray1 = data[idx1] * 0.299 + data[idx1 + 1] * 0.587 + data[idx1 + 2] * 0.114;
                    const gray2 = data[idx2] * 0.299 + data[idx2 + 1] * 0.587 + data[idx2 + 2] * 0.114;
                    noiseLevel += Math.abs(gray1 - gray2);
                  }
                }
                noiseLevel = noiseLevel / ((width / sampleSize) * (height / sampleSize));
                
                const analyzeTime = performance.now() - analyzeStart;
                
                // Decision logic for preprocessing
                const hasColorBackground = avgColorVariance > 15; // More sensitive color detection
                const isLowQuality = noiseLevel > 25 || avgContrast < 8;
                const needsPreprocessing = isLowQuality && !hasColorBackground;
                
                perfLog.log('🔍 Image Quality Analysis', {
                  duration: `${analyzeTime.toFixed(2)}ms`,
                  avgBrightness: avgBrightness.toFixed(1),
                  avgContrast: avgContrast.toFixed(1),
                  avgColorVariance: avgColorVariance.toFixed(1),
                  noiseLevel: noiseLevel.toFixed(1),
                  hasColorBackground,
                  needsPreprocessing,
                  reason: hasColorBackground 
                    ? 'Colored background - skip aggressive preprocessing'
                    : needsPreprocessing 
                      ? isLowQuality ? 'Low quality - needs preprocessing' : 'Unknown'
                      : 'Good quality - minimal preprocessing'
                });

                // Apply preprocessing if needed
                if (needsPreprocessing) {
                  const preprocessStart = performance.now();
                  
                  perfLog.log('⚙️ Auto Preprocessing Started', {
                    steps: ['grayscale', 'denoise', 'contrast', 'sharpen', 'binarize'],
                    algorithm: 'Adaptive based on image quality'
                  });
                  
                  const preprocessed = await ImagePreprocessor.preprocess(canvas, {
                    denoise: noiseLevel > 20,
                    sharpen: avgContrast < 10,
                    contrast: avgContrast < 15,
                    binarize: true,
                  });
                  
                  const preprocessTime = performance.now() - preprocessStart;
                  
                  perfLog.log('✨ Auto Preprocessing Complete', {
                    duration: `${preprocessTime.toFixed(2)}ms`,
                    pixelsProcessed: (width * height).toLocaleString(),
                    pixelsPerMs: ((width * height) / preprocessTime).toFixed(0),
                    outputFormat: 'PNG (lossless)'
                  });
                  
                  resolve(preprocessed);
                } else {
                  // Simple grayscale only for colored backgrounds or good quality images
                  const grayscaleStart = performance.now();
                  const imgData = ctx.getImageData(0, 0, width, height);
                  const data = imgData.data;

                  for (let i = 0; i < data.length; i += 4) {
                    const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
                    data[i] = gray;
                    data[i + 1] = gray;
                    data[i + 2] = gray;
                  }

                  ctx.putImageData(imgData, 0, 0);
                  const grayscaleTime = performance.now() - grayscaleStart;
                  
                  perfLog.log('⚙️ Simple Grayscale Applied', {
                    duration: `${grayscaleTime.toFixed(2)}ms`,
                    pixelsProcessed: (width * height).toLocaleString(),
                    method: 'Luminosity (0.299R + 0.587G + 0.114B)',
                    reason: hasColorBackground ? 'Colored background detected' : 'Good quality image'
                  });
                  
                  resolve(canvas.toDataURL('image/png'));
                }
              } else {
                perfLog.log('⚠️ Canvas Context Failed', {
                  fallback: 'Using original image'
                });
                resolve(imageData);
              }
            };
            
            img.onerror = () => {
              perfLog.log('❌ Image Load Error', {
                fallback: 'Using original data'
              });
              resolve(imageData);
            };
            
            img.src = imageData;
          });
        }


  const clearAll = () => {
    perfLog.log('Action', 'Clear all data');
    setImage(null);
    setText('');
    setProgress(0);
    setPdfPages([]);
    setCurrentPage(0);
    setIsPdfMode(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const copyToClipboard = () => {
    perfLog.log('Action', 'Copy to clipboard');
    navigator.clipboard.writeText(text);
  };

  const downloadText = () => {
    perfLog.log('Action', 'Download text');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ocr-result-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const rotateImage = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const goToNextPage = () => {
    if (currentPage < pdfPages.length - 1) {
      const nextPage = currentPage + 1;
      setCurrentPage(nextPage);
      setImage(pdfPages[nextPage]);
      setText('');
      perfLog.log('PDF Navigation', `Page ${nextPage + 1}/${pdfPages.length}`);
    }
  };

  const goToPrevPage = () => {
    if (currentPage > 0) {
      const prevPage = currentPage - 1;
      setCurrentPage(prevPage);
      setImage(pdfPages[prevPage]);
      setText('');
      perfLog.log('PDF Navigation', `Page ${prevPage + 1}/${pdfPages.length}`);
    }
  };

  const processAllPages = async () => {
    if (!isPdfMode || pdfPages.length === 0 || !schedulerRef.current) return;
    
    setIsProcessing(true);
    let allText = '';
    
    try {
      for (let i = 0; i < pdfPages.length; i++) {
        setProgress(Math.round((i / pdfPages.length) * 100));
        perfLog.log('Processing PDF Page', `${i + 1}/${pdfPages.length}`);
        
        const optimizedImage = await optimizeImage(pdfPages[i]);
        const result = await schedulerRef.current.addJob('recognize', optimizedImage);
        
        allText += `\n--- Page ${i + 1} ---\n${result.data.text}\n`;
      }
      
      setText(allText.trim());
      setProgress(100);
      perfLog.log('PDF Complete', `Processed ${pdfPages.length} pages`);
    } catch (error) {
      console.error('PDF OCR Error:', error);
      setText('เกิดข้อผิดพลาดในการประมวลผล PDF');
    } finally {
      setIsProcessing(false);
      setProgress(0);
    }
  };

  useEffect(() => {
    if (isReady && Object.keys(timingsRef.current).length > 0) {
      console.log('📈 Performance Summary:', timingsRef.current);
    }
  }, [isReady]);

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">OCR System</h1>
        <p className="subtitle">Extract text from images with precision • English & ไทย</p>
        {!isReady && (
          <div className="init-status">
            <div className="init-spinner"></div>
            <span>Loading OCR Engine... {progress}%</span>
          </div>
        )}
      </header>

      <main className="main">
        <div className="container">
          {!image ? (
            <>
              {isProcessing ? (
                <div className="upload-zone disabled">
                  <div className="processing">
                    <div className="spinner"></div>
                    <p className="processing-text">Loading PDF...</p>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${progress}%` }}></div>
                    </div>
                    <p className="progress-text">{progress}%</p>
                  </div>
                </div>
              ) : (
                <div
                  className={`upload-zone ${!isReady ? 'disabled' : ''} ${isDragging ? 'dragging' : ''}`}
                  onDrop={isReady ? handleDrop : undefined}
                  onDragOver={isReady ? handleDragOver : undefined}
                  onDragLeave={isReady ? handleDragLeave : undefined}
                  onClick={isReady ? () => fileInputRef.current?.click() : undefined}
                >
                  <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  <p className="upload-text">
                    {isReady ? (isDragging ? 'Drop image or PDF here' : 'Drop image or PDF here or click to upload') : 'Loading OCR Engine...'}
                  </p>
                  <p className="upload-hint">Supports JPG, PNG, WebP, PDF • Or press Ctrl+V to paste</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleImageUpload}
                    className="file-input"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="content-grid">
              <div className="image-panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    {isPdfMode ? `PDF - Page ${currentPage + 1}/${pdfPages.length}` : 'Image'}
                  </h2>
                  <div className="panel-actions">
                    {isPdfMode && (
                      <>
                        <button 
                          onClick={goToPrevPage} 
                          className="btn-icon" 
                          title="Previous Page"
                          disabled={currentPage === 0}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                          </svg>
                        </button>
                        <button 
                          onClick={goToNextPage} 
                          className="btn-icon" 
                          title="Next Page"
                          disabled={currentPage === pdfPages.length - 1}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                      </>
                    )}
                    <button onClick={rotateImage} className="btn-icon" title="Rotate">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    </button>
                    <button onClick={clearAll} className="btn-icon" title="Clear">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div className="image-container">
                  <img 
                    src={image} 
                    alt="Uploaded" 
                    className="preview-image"
                    style={{ transform: `rotate(${rotation}deg)` }}
                  />
                </div>
                {!isProcessing && (
                  <div style={{ padding: '1rem', display: 'flex', gap: '0.5rem', flexDirection: 'column' }}>
                    <button 
                      onClick={processImage} 
                      className="btn-primary"
                      style={{ 
                        padding: '0.75rem 1.5rem',
                        background: '#000000',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '1rem',
                        fontWeight: '600',
                        transition: 'all 0.2s',
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.transform = 'scale(1.02)';
                        e.currentTarget.style.background = '#333333';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.transform = 'scale(1)';
                        e.currentTarget.style.background = '#000000';
                      }}
                    >
                      {isPdfMode ? `Process Page ${currentPage + 1}` : 'Process Image'}
                    </button>
                    {isPdfMode && pdfPages.length > 1 && (
                      <button 
                        onClick={processAllPages} 
                        className="btn-secondary"
                        style={{ 
                          padding: '0.75rem 1.5rem',
                          background: 'white',
                          color: '#000000',
                          border: '2px solid #000000',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          fontWeight: '600',
                          transition: 'all 0.2s',
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.transform = 'scale(1.02)';
                          e.currentTarget.style.background = '#f5f5f5';
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.transform = 'scale(1)';
                          e.currentTarget.style.background = 'white';
                        }}
                      >
                        Process All {pdfPages.length} Pages
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="text-panel">
                <div className="panel-header">
                  <h2 className="panel-title">Extracted Text</h2>
                  {text && text.trim().length > 5 && (
                    <div className="panel-actions">
                      <button onClick={downloadText} className="btn-icon" title="Download">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                      </button>
                      <button onClick={copyToClipboard} className="btn-icon" title="Copy">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
                <div className="text-container">
                  {isProcessing ? (
                    <div className="processing">
                      <div className="spinner"></div>
                      <p className="processing-text">Processing...</p>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${progress}%` }}></div>
                      </div>
                      <p className="progress-text">{progress}%</p>
                    </div>
                  ) : text ? (
                    <>
                      {(text.trim().length <= 5) ? (
                        <div className="warning-state">
                          <svg className="warning-icon" viewBox="0 0 200 200" fill="none">
                            <circle cx="100" cy="100" r="80" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" opacity="0.3"/>
                            <path d="M100 60 L100 110" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                            <circle cx="100" cy="130" r="3" fill="currentColor"/>
                            <path d="M60 140 Q60 160 80 160 L120 160 Q140 160 140 140" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.5"/>
                          </svg>
                          <h3 className="warning-title">No Text Detected</h3>
                          <p className="warning-message">
                            This image doesn't contain readable text, or the content is not suitable for OCR.
                          </p>
                          <div className="warning-tips">
                            <p className="tips-title">What works best:</p>
                            <ul className="tips-list">
                              <li>Documents, receipts, or printed text</li>
                              <li>Screenshots of text content</li>
                              <li>Clear photos of signs or labels</li>
                              <li>High contrast (dark text on light background)</li>
                            </ul>
                            <p className="tips-title" style={{ marginTop: '1rem' }}>What doesn't work:</p>
                            <ul className="tips-list">
                              <li>Photos of people, landscapes, or objects</li>
                              <li>Artistic images, tattoos, or decorative patterns</li>
                              <li>Blurry or low-quality images</li>
                            </ul>
                          </div>
                        </div>
                      ) : (
                        <p className="extracted-text">{text}</p>
                      )}
                    </>
                  ) : (
                    <div className="empty-state">
                      <svg className="empty-icon" viewBox="0 0 200 200" fill="none">
                        <rect x="40" y="50" width="120" height="100" rx="4" stroke="currentColor" strokeWidth="2" opacity="0.3"/>
                        <line x1="60" y1="75" x2="100" y2="75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.3"/>
                        <line x1="60" y1="90" x2="140" y2="90" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.3"/>
                        <line x1="60" y1="105" x2="130" y2="105" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.3"/>
                        <line x1="60" y1="120" x2="110" y2="120" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.3"/>
                        <circle cx="150" cy="150" r="25" fill="white" stroke="currentColor" strokeWidth="2"/>
                        <path d="M145 150 L150 155 L160 142" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                      </svg>
                      <p className="empty-message">Click "Extract Text" to begin</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {image && !isProcessing && isReady && (
          <div className="actions">
            <button onClick={processImage} className="btn-primary">
              Extract Text
            </button>
          </div>
        )}
      </main>

      <footer className="disclaimer">
        <div className="disclaimer-content">
          <div className="disclaimer-item">
            <div className="disclaimer-icon-wrapper">
              <svg className="disclaimer-item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <div className="disclaimer-text">
              <h4 className="disclaimer-label">ความเป็นส่วนตัว</h4>
              <p className="disclaimer-value">ประมวลผลบนเบราว์เซอร์ ไม่ส่งข้อมูลไปเซิร์ฟเวอร์</p>
            </div>
          </div>
          <div className="disclaimer-item">
            <div className="disclaimer-icon-wrapper">
              <svg className="disclaimer-item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div className="disclaimer-text">
              <h4 className="disclaimer-label">ประมวลผลเร็ว</h4>
              <p className="disclaimer-value">ทำงานบนอุปกรณ์ด้วย WebAssembly</p>
            </div>
          </div>
          <div className="disclaimer-item">
            <div className="disclaimer-icon-wrapper">
              <svg className="disclaimer-item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="disclaimer-text">
              <h4 className="disclaimer-label">ความแม่นยำ</h4>
              <p className="disclaimer-value">ขึ้นอยู่กับคุณภาพรูปภาพและความชัดเจน</p>
            </div>
          </div>
        </div>
        <div className="disclaimer-footer">
          <span>ผู้พัฒนากำลังปรับปรุง Algorithm เพื่อความแม่นยำที่ดีขึ้นอย่างต่อเนื่อง • ขอบคุณที่ใช้บริการ • พัฒนาโดย Barron ItsHard</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
