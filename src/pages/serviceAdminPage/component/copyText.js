import { toast } from 'sonner'

// 글자를 복사하고 결과를 알린다. name 은 조사까지 붙인 이름이다('이메일을').
export const copyText = (text, name) =>
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success(`${name} 복사했어요.`))
    .catch(() => toast.error(`${name} 복사하지 못했어요.`))
