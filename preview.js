// ===== Live preview of the filled-out template =====
const previewBox = document.getElementById("docx-preview");
const previewStatus = document.getElementById("preview-status");
const templateForm = document.getElementById("fill-template-form");

async function showPreview() {
    previewStatus.textContent = "Loading preview...";

    // Collect every input that has a name="" into { piName: "...", department: "...", ... }
    const answers = Object.fromEntries(new FormData(templateForm));

    try {
        const response = await fetch(`${API_URL}/api/documents/generate/nsf-facilities`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify(answers)
        });

        if (!response.ok) {
            throw new Error("Could not create the preview.");
        }

        const wordFile = await response.blob();          // the .docx the backend sent back
        await docx.renderAsync(wordFile, previewBox);   // draw it inside the box
        previewStatus.textContent = "";
    } catch (error) {
        console.error("Preview error:", error);
        previewStatus.textContent = error.message;
    }

}

//Show the preview when the button gets clicked
document.getElementById("preview-btn")?.addEventListener("click", showPreview);

//Live updates: refresh the preview 1 second after the user stops typing
let previewTimer = null;

templateForm?.addEventListener("input", () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(showPreview, 1000);
});
