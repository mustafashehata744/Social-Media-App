import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Download } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { profileUrl } from '@/lib/urls'

interface Props {
  open: boolean
  onClose: () => void
  userId: string
  name: string
}

/** A real QR code for the profile link, drawn locally, nothing sent anywhere. */
export default function ProfileQrDialog({ open, onClose, userId, name }: Props) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [dataUrl, setDataUrl] = useState('')
  const link = profileUrl(userId)

  useEffect(() => {
    if (!open) return
    QRCode.toDataURL(link, { width: 512, margin: 1, color: { dark: '#0f766e', light: '#ffffff' } })
      .then(setDataUrl)
      .catch(() => setDataUrl(''))
  }, [open, link])

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast(t('تم نسخ رابط البروفايل', 'Profile link copied'))
    } catch {
      toast(t('مش قادر أنسخ الرابط', 'Could not copy the link'), 'error')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('رمز QR للبروفايل', 'Profile QR code')} size="sm">
      <div className="space-y-4 text-center">
        {dataUrl
          ? <img src={dataUrl} alt={t(`رمز QR لبروفايل ${name}`, `QR code for ${name}'s profile`)} className="mx-auto h-56 w-56 rounded-2xl border border-line bg-white p-2" />
          : <div className="mx-auto h-56 w-56 animate-pulse rounded-2xl bg-surface-2" />}
        <p className="break-all text-[11px] text-muted">{link}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => void copy()} className="btn-secondary flex-1">
            <Copy size={15} /> {t('نسخ الرابط', 'Copy link')}
          </button>
          <a
            href={dataUrl || undefined}
            download={`tawasol-${userId}.png`}
            className="btn-outline flex-1"
            aria-disabled={!dataUrl}
          >
            <Download size={15} /> {t('تحميل الرمز', 'Download')}
          </a>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">
          {t('الرمز بيتولد على جهازك، مفيش أي حاجة بتتبعت لأي خدمة خارجية.',
            'The code is generated on your device; nothing is sent to an outside service.')}
        </p>
      </div>
    </Modal>
  )
}
