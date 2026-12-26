import { useLingui as useUiMessages } from '@lingui/react/macro'
import { notifyError } from '#/lib/notifications'

export function useMediaCapacity(remaining: number) {
  const { t: _t } = useUiMessages()
  return (count: number) => {
    if (count <= remaining) return true
    notifyError(
      null,
      remaining <= 0
        ? _t({ message: 'This field is full. Replace or remove a file first.' })
        : remaining === 1
          ? _t({ message: 'Choose only one file.' })
          : _t({ message: `Choose at most ${remaining} files.` }),
    )
    return false
  }
}
