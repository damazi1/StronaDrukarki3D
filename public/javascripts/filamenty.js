const importForm = globalThis.document.querySelector('.import-form');

if (importForm) {
  const fileInput = globalThis.document.querySelector('#json-file');
  const fileName = globalThis.document.querySelector('.file-name');

  fileInput.addEventListener('change', () => {
    fileName.textContent = fileInput.files[0]?.name || 'Nie wybrano pliku';
  });

  importForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const status = globalThis.document.querySelector('.import-status');
    const file = fileInput.files[0];

    if (!file) {
      status.textContent = 'Wybierz plik JSON.';
      return;
    }

    try {
      const response = await globalThis.fetch('/filamenty/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: await file.text()
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Nie udało się zaimportować danych.');
      }

      status.textContent = `${result.count} filamentów zaimportowano.`;
      globalThis.setTimeout(() => globalThis.location.reload(), 700);
    } catch (error) {
      status.textContent = error.message;
    }
  });
}