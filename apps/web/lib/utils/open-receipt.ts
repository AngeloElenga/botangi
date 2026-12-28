/** Ouvre un reçu téléchargé par le client API authentifié de Botangi. */
export async function openReceiptWindow(download: () => Promise<Blob>): Promise<void> {
  const receiptWindow = window.open('about:blank', '_blank')
  if (!receiptWindow) {
    throw new Error('Le navigateur a bloqué la fenêtre du reçu. Autorisez les fenêtres contextuelles pour Botangi.')
  }

  receiptWindow.document.title = 'Reçu de paiement Botangi'
  receiptWindow.document.body.textContent = 'Chargement sécurisé du reçu…'

  try {
    const receipt = await download()
    if (receiptWindow.closed) return

    const receiptObjectUrl = URL.createObjectURL(receipt)
    receiptWindow.location.replace(receiptObjectUrl)
    window.setTimeout(() => URL.revokeObjectURL(receiptObjectUrl), 5 * 60 * 1000)
  } catch (error) {
    receiptWindow.close()
    throw error
  }
}
