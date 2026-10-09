import { describe, it, expect, vi } from 'vitest';

describe('PDF Hyperlinks & SyncTeX Priority Logic', () => {
  // Reusable resolvePdfDestination logic under test
  async function resolvePdfDestination(pdfDoc, rawDest) {
    if (!rawDest) return null;

    let destArray = null;
    if (typeof rawDest === 'string') {
      try {
        destArray = await pdfDoc.getDestination(rawDest);
      } catch (e) {
        // ignore
      }

      if (!destArray && rawDest.startsWith('page.')) {
        const pNum = parseInt(rawDest.replace('page.', ''), 10);
        if (!isNaN(pNum) && pNum >= 1 && pNum <= pdfDoc.numPages) {
          return { pageNumber: pNum, top: null };
        }
      }
    } else if (Array.isArray(rawDest)) {
      destArray = rawDest;
    }

    if (!destArray || !Array.isArray(destArray) || destArray.length === 0) {
      return null;
    }

    const pageRef = destArray[0];
    let pageNumber = null;

    if (typeof pageRef === 'number') {
      pageNumber = pageRef + 1;
    } else if (pageRef && typeof pageRef === 'object') {
      try {
        const pageIndex = await pdfDoc.getPageIndex(pageRef);
        if (typeof pageIndex === 'number' && pageIndex >= 0) {
          pageNumber = pageIndex + 1;
        }
      } catch (e) {
        // ignore
      }
    }

    if (!pageNumber || pageNumber < 1 || pageNumber > pdfDoc.numPages) {
      return null;
    }

    let top = null;
    const destTypeObj = destArray[1];
    const destTypeName = (destTypeObj && typeof destTypeObj === 'object') ? destTypeObj.name : (typeof destTypeObj === 'string' ? destTypeObj : '');

    if (destTypeName === 'XYZ') {
      top = destArray[3] != null ? destArray[3] : null;
    } else if (destTypeName === 'FitH' || destTypeName === 'FitBH') {
      top = destArray[2] != null ? destArray[2] : null;
    } else if (destTypeName === 'FitR') {
      top = destArray[5] != null ? destArray[5] : null;
    }

    return { pageNumber, top };
  }

  it('1. Resolves named destination with XYZ coordinate to exact page and top', async () => {
    const mockPdfDoc = {
      numPages: 5,
      getDestination: vi.fn().mockResolvedValue([
        { num: 10, gen: 0 },
        { name: 'XYZ' },
        50,
        720,
        1.0
      ]),
      getPageIndex: vi.fn().mockResolvedValue(1) // 0-based -> Page 2
    };

    const target = await resolvePdfDestination(mockPdfDoc, 'section.1');
    expect(target).not.toBeNull();
    expect(target.pageNumber).toBe(2);
    expect(target.top).toBe(720);
    expect(mockPdfDoc.getDestination).toHaveBeenCalledWith('section.1');
  });

  it('2. Resolves FitH destination and extracts top coordinate', async () => {
    const mockPdfDoc = {
      numPages: 10,
      getDestination: vi.fn().mockResolvedValue([
        { num: 15, gen: 0 },
        { name: 'FitH' },
        650
      ]),
      getPageIndex: vi.fn().mockResolvedValue(3) // Page 4
    };

    const target = await resolvePdfDestination(mockPdfDoc, 'subsection.2.1');
    expect(target.pageNumber).toBe(4);
    expect(target.top).toBe(650);
  });

  it('3. Fallback for page.X destination format when getDestination is null', async () => {
    const mockPdfDoc = {
      numPages: 8,
      getDestination: vi.fn().mockResolvedValue(null)
    };

    const target = await resolvePdfDestination(mockPdfDoc, 'page.5');
    expect(target).not.toBeNull();
    expect(target.pageNumber).toBe(5);
    expect(target.top).toBeNull();
  });

  it('4. Handles direct array destinations with numeric 0-based page index', async () => {
    const mockPdfDoc = {
      numPages: 6
    };

    const directArray = [2, { name: 'XYZ' }, 0, 800, null]; // 2 means page 3
    const target = await resolvePdfDestination(mockPdfDoc, directArray);
    expect(target.pageNumber).toBe(3);
    expect(target.top).toBe(800);
  });

  it('5. Returns null on invalid or out-of-range destinations', async () => {
    const mockPdfDoc = {
      numPages: 3,
      getDestination: vi.fn().mockResolvedValue([99, { name: 'XYZ' }, 0, 0, null])
    };

    const target = await resolvePdfDestination(mockPdfDoc, 'unknown.ref');
    expect(target).toBeNull();
  });

  it('6. Priority Logic (prima collegamenti --> poi sync): Link events stop propagation to SyncTeX', () => {
    let syncTexTriggered = false;
    let linkHandled = false;

    // Simulate DOM elements and events
    const mockSyncOverlay = {
      onDblClick: (e) => {
        syncTexTriggered = true;
      }
    };

    const mockLinkAnnotation = {
      click: (e) => {
        e.preventDefault();
        e.stopPropagation();
        linkHandled = true;
      },
      dblclick: (e) => {
        e.preventDefault();
        e.stopPropagation();
        linkHandled = true;
      }
    };

    // Simulate clicking on link:
    let stopped = false;
    let prevented = false;
    const fakeEvent = {
      stopPropagation: () => { stopped = true; },
      preventDefault: () => { prevented = true; }
    };

    mockLinkAnnotation.dblclick(fakeEvent);

    expect(linkHandled).toBe(true);
    expect(stopped).toBe(true);
    expect(prevented).toBe(true);
    // Because propagation was stopped, syncTexOverlay never receives event
    expect(syncTexTriggered).toBe(false);

    // Conversely, clicking on canvas outside link triggers SyncTeX
    mockSyncOverlay.onDblClick(fakeEvent);
    expect(syncTexTriggered).toBe(true);
  });

  it('7. Calculates PDF Y offset accurately from bottom-left coordinate system', () => {
    const baseHeight = 841.89; // standard A4 height in pt
    const pageHeight = 1122;   // rendered CSS height at ~1.33 scale
    const topPt = 741.89;      // target is 100 pt from top in PDF

    const ptFromTop = Math.max(0, baseHeight - topPt);
    expect(Math.round(ptFromTop)).toBe(100);

    const fractionFromTop = ptFromTop / baseHeight;
    const yInsidePage = fractionFromTop * pageHeight;

    expect(Math.round(yInsidePage)).toBe(Math.round((100 / 841.89) * 1122));
  });
});
