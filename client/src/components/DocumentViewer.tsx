import { useState, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface DocumentViewerProps {
  url: string;
  className?: string;
}

export default function DocumentViewer({ url, className = "" }: DocumentViewerProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pdfFailed, setPdfFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  // Reset state when URL changes
  useEffect(() => {
    setPageNumber(1);
    setLoading(true);
    setPdfFailed(false);
    setImageFailed(false);
    setNumPages(null);
  }, [url]);

  // Check if URL has a clear image extension
  const hasImageExtension = (() => {
    try {
      const urlObj = new URL(url, window.location.origin);
      const pathname = urlObj.pathname.toLowerCase();
      return /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(pathname);
    } catch {
      return /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(url.toLowerCase());
    }
  })();

  function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
    console.log('[PDF Viewer] Document loaded successfully:', {
      url,
      numPages,
      workerSrc: pdfjs.GlobalWorkerOptions.workerSrc,
    });
    setNumPages(numPages);
    setLoading(false);
  }

  function onDocumentLoadError(error: any) {
    console.error('[PDF Viewer] Failed to load as PDF:', {
      url,
      error: error?.message || error,
      errorDetails: error,
      workerSrc: pdfjs.GlobalWorkerOptions.workerSrc,
    });
    console.log('[PDF Viewer] Attempting to render as image instead...');
    setPdfFailed(true);
    setLoading(false);
  }

  const goToPrevPage = () => setPageNumber((prev) => Math.max(prev - 1, 1));
  const goToNextPage = () => setPageNumber((prev) => Math.min(prev + 1, numPages || 1));

  // If both PDF and image rendering failed, show error
  if (pdfFailed && imageFailed) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 p-4">
        <p className="text-muted-foreground text-center">Failed to load document</p>
        <p className="text-xs text-muted-foreground text-center">
          Check browser console for details (F12)
        </p>
        <p className="text-xs text-muted-foreground text-center max-w-md break-all">
          URL: {url}
        </p>
      </div>
    );
  }

  // If URL has clear image extension, render as image directly
  if (hasImageExtension) {
    return (
      <>
        {loading && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}
        <img
          src={url}
          alt="Document"
          className={`${className} ${loading ? 'hidden' : ''}`}
          onError={() => {
            console.error('[Image Viewer] Failed to load image:', { url });
            setImageFailed(true);
            setLoading(false);
          }}
          onLoad={() => setLoading(false)}
        />
      </>
    );
  }

  // If PDF rendering failed, fall back to image
  if (pdfFailed) {
    return (
      <>
        {loading && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}
        <img
          src={url}
          alt="Document"
          className={`${className} ${loading ? 'hidden' : ''}`}
          onError={() => {
            console.error('[Image Viewer] Failed to load as image after PDF failure:', { url });
            setImageFailed(true);
            setLoading(false);
          }}
          onLoad={() => {
            console.log('[Image Viewer] Successfully loaded as image after PDF failure');
            setLoading(false);
          }}
        />
      </>
    );
  }

  // Default: Try rendering as PDF first (for extensionless URLs or .pdf files)
  return (
    <div className="flex flex-col items-center h-full w-full">
      {loading && (
        <div className="flex items-center justify-center h-full">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}
      <div className={`flex-1 overflow-auto ${loading ? 'hidden' : ''}`}>
        <Document
          file={url}
          onLoadSuccess={onDocumentLoadSuccess}
          onLoadError={onDocumentLoadError}
          loading={
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          }
        >
          <Page
            pageNumber={pageNumber}
            renderTextLayer={true}
            renderAnnotationLayer={true}
            className={className}
          />
        </Document>
      </div>
      {numPages && numPages > 1 && !loading && (
        <div className="flex items-center gap-4 p-4 bg-background border-t">
          <Button
            variant="outline"
            size="icon"
            onClick={goToPrevPage}
            disabled={pageNumber <= 1}
            data-testid="button-prev-page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-medium" data-testid="text-page-info">
            Page {pageNumber} of {numPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={goToNextPage}
            disabled={pageNumber >= numPages}
            data-testid="button-next-page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
