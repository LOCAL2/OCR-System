// PDF processing utilities

export interface PDFPage {
  pageNumber: number;
  image: string;
  width: number;
  height: number;
}

// Declare global pdfjs from CDN
declare global {
  interface Window {
    pdfjsLib: any;
  }
}

export class PDFProcessor {
  static async convertPDFToImages(
    file: File, 
    scale: number = 2,
    onProgress?: (progress: number, current: number, total: number) => void
  ): Promise<PDFPage[]> {
    // Use pdfjs from CDN (loaded via script tag in index.html)
    const pdfjsLib = window.pdfjsLib || (await import('pdfjs-dist')).default || (await import('pdfjs-dist'));
    
    // Set worker path
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs';
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const pages: PDFPage[] = [];
    const totalPages = pdf.numPages;
    
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      // Update progress
      if (onProgress) {
        const progress = Math.round((pageNum / totalPages) * 100);
        onProgress(progress, pageNum, totalPages);
      }
      
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      
      if (!context) continue;
      
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      await page.render({
        canvasContext: context,
        viewport: viewport,
        canvas: canvas
      }).promise;
      
      pages.push({
        pageNumber: pageNum,
        image: canvas.toDataURL('image/png'),
        width: viewport.width,
        height: viewport.height,
      });
    }
    
    return pages;
  }
  
  static async convertSinglePage(file: File, pageNumber: number = 1, scale: number = 2): Promise<string> {
    // Use pdfjs from CDN (loaded via script tag in index.html)
    const pdfjsLib = window.pdfjsLib || (await import('pdfjs-dist')).default || (await import('pdfjs-dist'));
    
    // Set worker path
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs';
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    if (!context) throw new Error('Cannot get canvas context');
    
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    
    await page.render({
      canvasContext: context,
      viewport: viewport,
      canvas: canvas
    }).promise;
    
    return canvas.toDataURL('image/png');
  }
}
