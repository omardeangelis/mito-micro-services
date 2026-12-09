import * as React from "react"
import { format, type Locale } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar, type CalendarProps } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { type Matcher } from "react-day-picker"

// The trigger as a field (AC11): card with an input border, the halo of the
// ring on focus and of destructive on error. The focus is the border and the
// halo, so `outline-0` takes the outline of Button off
const triggerField =
  "h-7.5 rounded-control border border-input bg-card px-2.5 text-sm font-normal hover:border-input-hover hover:bg-card focus-visible:border-ring focus-visible:outline-0 focus-visible:ring-[3px] focus-visible:ring-ring-soft aria-invalid:border-destructive-text aria-invalid:ring-[3px] aria-invalid:ring-destructive-ring disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"

export function DatePicker(defaultDate: Date) {
  const [date, setDate] = React.useState<Date>(defaultDate ?? new Date())

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          className={cn(
            triggerField,
            "w-[280px] justify-start text-left",
            !date && "text-muted-foreground"
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {date ? format(date, "PPP") : <span>Scegl una data</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          showOutsideDays={true}
          fixedWeeks
          defaultMonth={date}
          startMonth={new Date(1900, 0)}
          endMonth={new Date(2050, 11)}
          selected={date}
          onSelect={(value) => setDate(value ?? new Date())}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}

interface DatePickerFormItemProps {
  fieldValue: Date | null | undefined
  onChange: (e: unknown) => void
  label: string
  onlyFuture?: boolean
  disabled?: Matcher
  /** Of the dates shown (default: English) */
  locale?: Locale
  /** Of the trigger button */
  className?: string
  /** Of the label (default `mb-1`, the space the other forms have today) */
  labelClassName?: string
}

type FormItemProps = React.ComponentProps<typeof FormItem>

export function DatePickerFormItem({
  fieldValue,
  onChange,
  label,
  onlyFuture,
  disabled,
  locale,
  className,
  labelClassName = "mb-1",
  fromDate,
  fromYear,
  ...rest
}: DatePickerFormItemProps & FormItemProps & CalendarProps) {
  const disabledDates = React.useCallback(
    (date: Date) => {
      if (!onlyFuture) return date < new Date("1900-01-01")
      return date < new Date()
    },
    [onlyFuture]
  )
  return (
    <FormItem className="flex flex-col" {...rest}>
      <FormLabel className={labelClassName}>{label}</FormLabel>
      <Popover>
        <PopoverTrigger asChild>
          <FormControl>
            <Button
              variant={"outline"}
              className={cn(
                triggerField,
                "min-w-[240px] pl-3 text-left",
                !fieldValue && "text-muted-foreground",
                className
              )}
            >
              {fieldValue ? (
                format(fieldValue, "PPP", { locale })
              ) : (
                <span>Scegli una data</span>
              )}
              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
            </Button>
          </FormControl>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            locale={locale}
            mode="single"
            captionLayout="dropdown"
            fixedWeeks
            showOutsideDays={true}
            defaultMonth={fieldValue ?? undefined}
            startMonth={new Date(1900, 0)}
            endMonth={new Date(2050, 11)}
            selected={fieldValue ?? undefined}
            onSelect={onChange}
            disabled={disabled ?? disabledDates}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      <FormMessage />
    </FormItem>
  )
}
