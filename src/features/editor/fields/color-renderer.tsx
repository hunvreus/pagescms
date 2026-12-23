import { useLingui } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import PipetteIcon from '@hugeicons/core-free-icons/PipetteIcon'
import { HexAlphaColorPicker, HexColorPicker } from 'react-colorful'
import { ColorSwatch } from '#/components/color-swatch'
import { Button } from '#/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#/components/ui/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#/components/ui/popover'
import {
  colorFormats,
  isColorFormat,
  parseColor,
  formatColor,
} from '#/shared/color'
import type { ColorFormat } from '#/shared/color'
import { useState } from 'react'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '#/components/ui/select'
import { isRecord } from '#/shared/json'
import { notifyError } from '#/lib/notifications'
import type { FieldRendererProps } from './field-renderer-registry'

type ScreenPicker = new () => { open: () => Promise<{ sRGBHex: string }> }

export function ColorRenderer({
  field,
  id,
  label,
  value,
  onChange,
  required,
  invalid,
  errorId,
  disabled,
  renderField,
}: FieldRendererProps) {
  const { t } = useLingui()
  const options = isRecord(field.options) ? field.options : {}
  const alpha = options.alpha === true
  const storage = isColorFormat(options.format) ? options.format : 'hex'
  const [selected, setSelected] = useState<ColorFormat>()
  const display = selected ?? storage
  const raw = typeof value === 'string' ? value : ''
  const parsed = parseColor(raw, alpha)
  const color = parsed && formatColor(parsed, 'hex')
  const presets = Array.isArray(options.presets)
    ? Array.from(new Set(options.presets)).flatMap((preset) => {
        const rgb = parseColor(preset, alpha)
        return rgb && typeof preset === 'string'
          ? [{ label: preset, color: formatColor(rgb, 'hex') }]
          : []
      })
    : []
  const shown =
    parsed && display !== storage ? formatColor(parsed, display) : raw
  // Keep the typed representation while editing, including digits lost to storage rounding.
  const [draft, setDraft] = useState<{ text: string; stored: string }>()
  function change(text: string, typing = false) {
    const next = parseColor(text, alpha)
    const stored = next ? formatColor(next, storage) : text
    setDraft(typing && next && display !== 'hex' ? { text, stored } : undefined)
    onChange(stored)
  }
  const Picker = alpha ? HexAlphaColorPicker : HexColorPicker
  const EyeDropper = (
    globalThis as typeof globalThis & { EyeDropper?: ScreenPicker }
  ).EyeDropper
  const choose = t`Choose color for ${label}`
  const sample = t`Pick color from screen`
  const formatLabel = t`Display format for ${label}`
  return renderField(
    <InputGroup dir="ltr">
      <InputGroupAddon>
        <Popover>
          <PopoverTrigger asChild>
            <InputGroupButton
              size="icon-xs"
              disabled={disabled}
              aria-label={choose}
            >
              <ColorSwatch color={color} />
            </InputGroupButton>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            aria-label={choose}
            className="w-64 max-w-[calc(100vw-2rem)] p-3"
            sideOffset={8}
          >
            <Picker
              color={color ?? '#000000'}
              onChange={(hex) => change(hex)}
              className="field-color-picker"
            />
            {presets.length > 0 && (
              <div className="flex max-h-28 flex-wrap gap-1 overflow-auto border-t pt-2">
                {presets.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={preset.label}
                    aria-pressed={color === preset.color}
                    className="aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-ring"
                    onClick={() => change(preset.label)}
                  >
                    <ColorSwatch color={preset.color} />
                  </Button>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
      </InputGroupAddon>
      <InputGroupInput
        id={id}
        disabled={disabled && field.readonly !== true}
        readOnly={field.readonly === true}
        required={required}
        aria-invalid={invalid || undefined}
        aria-describedby={errorId}
        autoComplete="off"
        spellCheck={false}
        placeholder={display === 'hex' ? '#RRGGBB' : display + '(…)'}
        value={draft && draft.stored === raw ? draft.text : shown}
        onChange={(event) => change(event.target.value, true)}
        onBlur={() => setDraft(undefined)}
      />
      <InputGroupAddon align="inline-end">
        <Select
          value={display}
          onValueChange={(next) => {
            if (isColorFormat(next)) setSelected(next)
          }}
        >
          <SelectTrigger
            aria-label={formatLabel}
            size="sm"
            className="h-6! gap-1 border-none px-1.5 text-xs text-muted-foreground hover:bg-muted"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end" className="min-w-28">
            {colorFormats.map((format) => (
              <SelectItem key={format} value={format}>
                {format.toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </InputGroupAddon>
      {EyeDropper && !disabled && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={sample}
            title={sample}
            onClick={async () => {
              try {
                const { sRGBHex } = await new EyeDropper().open()
                change(sRGBHex)
              } catch (error) {
                if (
                  error instanceof DOMException &&
                  error.name === 'AbortError'
                )
                  return
                notifyError(error, t`Could not pick a color from the screen.`)
              }
            }}
          >
            <HugeiconsIcon icon={PipetteIcon} aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>,
  )
}
