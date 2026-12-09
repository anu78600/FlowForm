import {
  AlignLeft,
  AtSign,
  CalendarDays,
  CircleDot,
  Clock,
  Hash,
  Heading,
  Info,
  Paperclip,
  Percent,
  Phone,
  SquareCheck,
  SquareChevronDown,
  Star,
  TextCursorInput,
  ToggleRight,
  type LucideIcon,
} from "lucide-react"

import type { QuestionType } from "@/lib/forms/question-types"

/** One icon per question type, used by the palette, the canvas and the settings panel. */
export const QUESTION_ICONS: Record<QuestionType, LucideIcon> = {
  short_text: TextCursorInput,
  long_text: AlignLeft,
  email: AtSign,
  phone: Phone,
  number: Hash,
  percentage: Percent,
  rating: Star,
  date: CalendarDays,
  time: Clock,
  single_choice: CircleDot,
  multiple_choice: SquareCheck,
  dropdown: SquareChevronDown,
  yes_no: ToggleRight,
  file_upload: Paperclip,
  section: Heading,
  info: Info,
}
