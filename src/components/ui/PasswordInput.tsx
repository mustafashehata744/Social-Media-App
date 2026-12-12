import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  wrapperClassName?: string
}

export default function PasswordInput({ wrapperClassName = '', ...props }: Props) {
  const [visible, setVisible] = useState(false)
  const { t } = useLanguage()
  return (
    <div className={`relative ${wrapperClassName}`}>
      <input {...props} type={visible ? 'text' : 'password'} className="input pl-11" />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted transition hover:text-primary"
        aria-label={visible ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
