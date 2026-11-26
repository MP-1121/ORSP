// ===== Word layout view: shows the filled .docx exactly as Word would =====
// Uses currentTemplate and collectTemplateAnswers() from script.js (Omar's code)
const viewHighlightedBtn = document.getElementById("view-highlighted-btn");
const viewWordBtn = document.getElementById("view-word-btn");
const highlightedBox = document.getElementById("template-preview");   // Omar's view
const wordBox = document.getElementById("word-preview");              // your view
const wordStatus = document.getElementById("word-preview-status");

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
        await docx.renderAsync(wordFile, wordBox);     // draw it like Word would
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