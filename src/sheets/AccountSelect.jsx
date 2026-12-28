import { Select } from '../ui.jsx'
/** 空字串＝使用者選了「不記帳戶」；null＝還沒選過（對方幫忙記的） */
export default ({ app, label, value, onChange, keep }) => <Select label={label} value={value} onChange={onChange}
  options={[['', '不記帳戶'], ...app.accounts.filter((a) => !a.archived || a.id === keep).map((a) => [a.id, a.name])]} />
