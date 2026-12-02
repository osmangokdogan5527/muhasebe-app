// Seçimle kopyalamayı tıklama sırasında, tarayıcının kullanıcı izni geçerliyken dene.
export async function copyStatementLink(input: HTMLInputElement): Promise<boolean> {
  const link = input.value;
  input.focus();
  input.select();
  input.setSelectionRange(0, link.length);

  if (window.electronAPI?.copyStatementLink) {
    try {
      if (await window.electronAPI.copyStatementLink(link)) return true;
    } catch {
      // Yerel pano kullanılamazsa tarayıcının yöntemlerine geç.
    }
  }
  try {
    if (document.execCommand('copy')) return true;
  } catch {
    // Bazı tarayıcılar yalnızca Clipboard API'yi destekler.
  }
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    return false;
  }
}
