import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { getPublicAppOrigin } from '@/lib/config/env'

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

    const html = await receipt.text()
    const documentHtml = new DOMParser().parseFromString(html, 'text/html')
    const qrPlaceholder = documentHtml.querySelector<HTMLElement>(
      '[data-document-verification-token], [data-document-verification-path]',
    )
    const verificationToken = qrPlaceholder?.dataset.documentVerificationToken
    const verificationPath = qrPlaceholder?.dataset.documentVerificationPath
    if (qrPlaceholder && (verificationToken || verificationPath)) {
      const appOrigin = getPublicAppOrigin() || window.location.origin
      const verificationUrl = new URL('/verify', appOrigin)
      if (verificationToken) verificationUrl.searchParams.set('token', verificationToken)
      else if (verificationPath) verificationUrl.searchParams.set('path', verificationPath)
      const mount = document.createElement('div')
      const root = createRoot(mount)
      flushSync(() => {
        root.render(createElement(QRCodeSVG, { value: verificationUrl.toString(), size: 256, level: 'L', includeMargin: true }))
      })
      const svg = mount.querySelector('svg')
      root.unmount()
      if (!svg) throw new Error('Le QR code de vérification n’a pas pu être généré.')
      qrPlaceholder.replaceChildren(documentHtml.importNode(svg, true))
      const localOriginNotice = documentHtml.querySelector<HTMLElement>('[data-local-origin-notice]')
      if (localOriginNotice && ['localhost', '127.0.0.1', '::1'].includes(new URL(appOrigin).hostname)) {
        localOriginNotice.hidden = false
      }
    }

    const printableReceipt = new Blob([`<!doctype html>${documentHtml.documentElement.outerHTML}`], { type: 'text/html;charset=utf-8' })
    const receiptObjectUrl = URL.createObjectURL(printableReceipt)
    receiptWindow.location.replace(receiptObjectUrl)
    window.setTimeout(() => URL.revokeObjectURL(receiptObjectUrl), 5 * 60 * 1000)
  } catch (error) {
    receiptWindow.close()
    throw error
  }
}
