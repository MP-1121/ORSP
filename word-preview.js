// ===== Word layout view: shows the filled .docx exactly as Word would =====
// Uses currentTemplate and collectTemplateAnswers() from script.js (Omar's code)
const viewHighlightedBtn = document.getElementById("view-highlighted-btn");
const viewWordBtn = document.getElementById("view-word-btn");
const highlightedBox = document.getElementById("template-preview");   // Omar's view
const wordBox = document.getElementById("word-preview");              // your view
const wordStatus = document.getElementById("word-preview-status");

// docx-preview shows a cropped picture (a picture where Word only shows part of it)
// by enlarging the whole image with "transform: scale(...)" and clipping it.
// A transform doesn't take up space on the page, so the enlarged picture spills over
// the text next to it (Demographics - Webb County has two charts cropped from one image).
// Here we redo the crop with real sizes: a box that hides what's outside it,
// and the full image moved so only the cropped part shows.
function fixCroppedPictures(container) {
    container.querySelectorAll("img").forEach((img) => {
        // clip-path: rect(top right bottom left) as % of the full image
        const match = (img.style.clipPath || "").match(/rect\(\s*([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\s*\)/);
        if (!match) return;
        const [top, right, bottom, left] = match.slice(1).map((value) => Number(value) / 100);
        const visibleWidth = right - left;     // part of the image width Word shows
        const visibleHeight = bottom - top;    // part of the image height Word shows
        if (visibleWidth <= 0 || visibleHeight <= 0) return;

        const unit = (img.style.width.match(/[a-z%]+$/) || ["pt"])[0];
        const boxWidth = parseFloat(img.style.width);    // size of the cropped picture on the page
        const boxHeight = parseFloat(img.style.height);
        if (!boxWidth || !boxHeight) return;
        const fullWidth = boxWidth / visibleWidth;       // size of the whole image
        const fullHeight = boxHeight / visibleHeight;

        const box = img.parentElement;
        box.style.overflow = "hidden";
        box.style.position = "relative";
        box.style.width = `${boxWidth}${unit}`;
        box.style.height = `${boxHeight}${unit}`;

        img.style.clipPath = "none";
        img.style.transform = "none";
        img.style.position = "absolute";
        img.style.maxWidth = "none";
        img.style.width = `${fullWidth}${unit}`;
        img.style.height = `${fullHeight}${unit}`;
        img.style.left = `${-left * fullWidth}${unit}`;
        img.style.top = `${-top * fullHeight}${unit}`;
    });
}

// A picture that "floats" lets text flow beside it. When the picture (or two of them side
// by side) is almost as wide as the page, the browser squeezes that text into a column one
// word wide, which Word never does. For wide floating pictures, stop the float so they sit
// in their own line and the text continues underneath, like in Word.
function fixWideFloatingPictures(container) {
    container.querySelectorAll("img, svg").forEach((picture) => {
        const box = picture.parentElement;
        if (!box || !["left", "right"].includes(box.style.float)) return;

        const page = box.closest("section") || container;
        const pageStyle = getComputedStyle(page);
        const textWidth = page.clientWidth - parseFloat(pageStyle.paddingLeft) - parseFloat(pageStyle.paddingRight);
        if (!textWidth || box.offsetWidth < textWidth * 0.4) return;   // small pictures can keep text beside them

        box.style.float = "none";
        box.style.display = "inline-block";
        box.style.verticalAlign = "top";
        box.style.margin = "0 4pt 6pt";
    });
}

// Draw a .docx file (Blob) into a box like Word would, with the picture fixes.
// Used by Fill Out Template (above) and by the ORSP review panel (script.js).
async function renderWordLayout(wordFile, box) {
    box.innerHTML = "";
    await docx.renderAsync(wordFile, box);
    fixCroppedPictures(box);         // stop cropped pictures from covering the text
    fixWideFloatingPictures(box);    // wide pictures: text goes under them, not beside
}

// Show Omar's highlighted preview, hide the Word layout
function showHighlightedView() {
    highlightedBox.hidden = false;
    wordBox.hidden = true;
    wordStatus.hidden = true;
    viewHighlightedBtn.classList.add("primary");
    viewWordBtn.classList.remove("primary");
}

// Build the real .docx for the selected template and draw it
async function showWordView() {
    if (!currentTemplate) return;

    highlightedBox.hidden = true;
    wordBox.hidden = false;
    viewWordBtn.classList.add("primary");
    viewHighlightedBtn.classList.remove("primary");

    wordStatus.hidden = false;
    wordStatus.textContent = "Loading Word layout...";

    try {
        const response = await fetch(`${API_URL}/api/documents/generate/${currentTemplate.type}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(collectTemplateAnswers())
        });

        if (!response.ok) {
            throw new Error("Could not create the Word layout.");
        }

        const wordFile = await response.blob();        // the filled .docx from the server
        await renderWordLayout(wordFile, wordBox);     // draw it like Word would
        wordStatus.hidden = true;
    } catch (error) {
        console.error("Word layout error:", error);
        wordStatus.textContent = error.message;
    }
}

viewHighlightedBtn?.addEventListener("click", showHighlightedView);
viewWordBtn?.addEventListener("click", showWordView);

// When the user clicks Omar's "Preview" button again, start on his highlighted view
document.getElementById("preview-template-btn")?.addEventListener("click", showHighlightedView);