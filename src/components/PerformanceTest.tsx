import { useState, useRef } from 'react';
import { createWorker, createScheduler } from 'tesseract.js';

interface TestResult {
  testName: string;
  duration: number;
  accuracy: number;
  confidence: number;
  textLength: number;
  wordsPerSecond: number;
  charactersPerSecond: number;
  memoryUsage?: number;
}

interface TestImage {
  name: string;
  url: string;
  expectedText: string;
  description: string;
}

export const PerformanceTest = () => {
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentTest, setCurrentTest] = useState('');
  const schedulerRef = useRef<any>(null);
  const [progress, setProgress] = useState(0);

  // Test images with different characteristics
  const testImages: TestImage[] = [
    {
      name: 'Simple Text',
      url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      expectedText: 'Hello World Test',
      description: 'Basic text recognition test'
    },
    {
      name: 'Numbers Only',
      url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      expectedText: '1234567890',
      description: 'Number recognition test'
    },
    {
      name: 'Mixed Content',
      url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      expectedText: 'Test123!@#',
      description: 'Mixed characters and symbols'
    }
  ];

  const initializeScheduler = async () => {
    const scheduler = createScheduler();
    const workerCount = navigator.hardwareConcurrency || 4;
    
    for (let i = 0; i < workerCount; i++) {
      const worker = await createWorker('eng+tha', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setProgress(Math.round(m.progress * 100));
          }
        }
      });
      scheduler.addWorker(worker);
    }
    
    schedulerRef.current = scheduler;
    return scheduler;
  };

  const calculateAccuracy = (extractedText: string, expectedText: string): number => {
    const extracted = extractedText.toLowerCase().trim();
    const expected = expectedText.toLowerCase().trim();
    
    if (extracted === expected) return 100;
    
    const levenshteinDistance = (a: string, b: string): number => {
      const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));
      
      for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
      for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
      
      for (let j = 1; j <= b.length; j++) {
        for (let i = 1; i <= a.length; i++) {
          const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
          matrix[j][i] = Math.min(
            matrix[j][i - 1] + 1,
            matrix[j - 1][i] + 1,
            matrix[j - 1][i - 1] + indicator
          );
        }
      }
      
      return matrix[b.length][a.length];
    };
    
    const distance = levenshteinDistance(extracted, expected);
    const maxLength = Math.max(extracted.length, expected.length);
    return Math.max(0, ((maxLength - distance) / maxLength) * 100);
  };

  const runSingleTest = async (testImage: TestImage): Promise<TestResult> => {
    const startTime = performance.now();
    setCurrentTest(testImage.name);
    
    try {
      const result = await schedulerRef.current.addJob('recognize', testImage.url);
      const endTime = performance.now();
      const duration = endTime - startTime;
      
      const extractedText = result.data.text;
      const accuracy = calculateAccuracy(extractedText, testImage.expectedText);
      const confidence = result.data.confidence;
      const textLength = extractedText.length;
      
      const wordsPerSecond = (extractedText.split(/\s+/).length) / (duration / 1000);
      const charactersPerSecond = textLength / (duration / 1000);
      
      // Memory usage (if available)
      const memoryUsage = (performance as any).memory ? 
        Math.round((performance as any).memory.usedJSHeapSize / 1024 / 1024) : undefined;
      
      return {
        testName: testImage.name,
        duration,
        accuracy,
        confidence,
        textLength,
        wordsPerSecond,
        charactersPerSecond,
        memoryUsage
      };
    } catch (error) {
      console.error(`Error in test ${testImage.name}:`, error);
      return {
        testName: testImage.name,
        duration: 0,
        accuracy: 0,
        confidence: 0,
        textLength: 0,
        wordsPerSecond: 0,
        charactersPerSecond: 0
      };
    }
  };

  const runAllTests = async () => {
    setIsRunning(true);
    setTestResults([]);
    setProgress(0);
    
    try {
      await initializeScheduler();
      
      const results: TestResult[] = [];
      
      for (const testImage of testImages) {
        const result = await runSingleTest(testImage);
        results.push(result);
        setTestResults([...results]);
      }
      
      // Calculate overall statistics
      const avgDuration = results.reduce((sum, r) => sum + r.duration, 0) / results.length;
      const avgAccuracy = results.reduce((sum, r) => sum + r.accuracy, 0) / results.length;
      const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
      const avgWordsPerSecond = results.reduce((sum, r) => sum + r.wordsPerSecond, 0) / results.length;
      
      console.log('=== PERFORMANCE TEST RESULTS ===');
      console.log(`Average Duration: ${avgDuration.toFixed(2)}ms`);
      console.log(`Average Accuracy: ${avgAccuracy.toFixed(2)}%`);
      console.log(`Average Confidence: ${avgConfidence.toFixed(2)}%`);
      console.log(`Average Speed: ${avgWordsPerSecond.toFixed(2)} words/sec`);
      
    } catch (error) {
      console.error('Test suite error:', error);
    } finally {
      setIsRunning(false);
      setCurrentTest('');
      setProgress(0);
    }
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <h2>OCR Performance & Accuracy Test Suite</h2>
      
      <div style={{ marginBottom: '20px' }}>
        <button 
          onClick={runAllTests}
          disabled={isRunning}
          style={{
            padding: '10px 20px',
            backgroundColor: isRunning ? '#ccc' : '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: isRunning ? 'not-allowed' : 'pointer'
          }}
        >
          {isRunning ? `Running: ${currentTest} (${progress}%)` : 'Run All Tests'}
        </button>
      </div>

      {isRunning && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{ width: '100%', backgroundColor: '#f0f0f0', borderRadius: '5px' }}>
            <div 
              style={{ 
                width: `${progress}%`, 
                height: '20px', 
                backgroundColor: '#007bff',
                borderRadius: '5px',
                transition: 'width 0.3s ease'
              }}
            />
          </div>
        </div>
      )}

      {testResults.length > 0 && (
        <div>
          <h3>Test Results</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8f9fa' }}>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Test Name</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Duration</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Accuracy</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Confidence</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Words/sec</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Chars/sec</th>
                <th style={{ padding: '10px', border: '1px solid #ddd' }}>Memory (MB)</th>
              </tr>
            </thead>
            <tbody>
              {testResults.map((result, index) => (
                <tr key={index}>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>{result.testName}</td>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>
                    {formatDuration(result.duration)}
                  </td>
                  <td style={{ 
                    padding: '10px', 
                    border: '1px solid #ddd',
                    color: result.accuracy >= 90 ? 'green' : result.accuracy >= 70 ? 'orange' : 'red'
                  }}>
                    {result.accuracy.toFixed(1)}%
                  </td>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>
                    {result.confidence.toFixed(1)}%
                  </td>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>
                    {result.wordsPerSecond.toFixed(1)}
                  </td>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>
                    {result.charactersPerSecond.toFixed(0)}
                  </td>
                  <td style={{ padding: '10px', border: '1px solid #ddd' }}>
                    {result.memoryUsage || 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: '20px', padding: '15px', backgroundColor: '#f8f9fa', borderRadius: '5px' }}>
            <h4>Summary Statistics</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <div>
                <strong>Average Duration:</strong> {
                  formatDuration(testResults.reduce((sum, r) => sum + r.duration, 0) / testResults.length)
                }
              </div>
              <div>
                <strong>Average Accuracy:</strong> {
                  (testResults.reduce((sum, r) => sum + r.accuracy, 0) / testResults.length).toFixed(1)
                }%
              </div>
              <div>
                <strong>Average Confidence:</strong> {
                  (testResults.reduce((sum, r) => sum + r.confidence, 0) / testResults.length).toFixed(1)
                }%
              </div>
              <div>
                <strong>Average Speed:</strong> {
                  (testResults.reduce((sum, r) => sum + r.wordsPerSecond, 0) / testResults.length).toFixed(1)
                } words/sec
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
