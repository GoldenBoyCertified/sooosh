import { HugeiconsIcon } from "@hugeicons/react"
import type { ComponentProps } from "react"
import {
  Alert02Icon as H_Alert02Icon,
  AlertCircleIcon as H_AlertCircleIcon,
  ArrowDown01Icon as H_ArrowDown01Icon,
  ArrowDown02Icon as H_ArrowDown02Icon,
  ArrowLeft01Icon as H_ArrowLeft01Icon,
  ArrowLeft02Icon as H_ArrowLeft02Icon,
  ArrowRight01Icon as H_ArrowRight01Icon,
  ArrowRight02Icon as H_ArrowRight02Icon,
  ArrowTurnBackwardIcon as H_ArrowTurnBackwardIcon,
  ArrowUp01Icon as H_ArrowUp01Icon,
  ArrowUp02Icon as H_ArrowUp02Icon,
  BellRingIcon as H_BellRingIcon,
  Bookmark02Icon as H_Bookmark02Icon,
  Brain02Icon as H_Brain02Icon,
  Briefcase02Icon as H_Briefcase02Icon,
  Building03Icon as H_Building03Icon,
  Calendar03Icon as H_Calendar03Icon,
  CalendarClockIcon as H_CalendarClockIcon,
  Cancel01Icon as H_Cancel01Icon,
  CancelCircleIcon as H_CancelCircleIcon,
  CheckmarkCircle02Icon as H_CheckmarkCircle02Icon,
  CircleIcon as H_CircleIcon,
  ClipboardPasteIcon as H_ClipboardPasteIcon,
  Copy01Icon as H_Copy01Icon,
  CornerDownLeftIcon as H_CornerDownLeftIcon,
  Delete02Icon as H_Delete02Icon,
  Download02Icon as H_Download02Icon,
  Edit01Icon as H_Edit01Icon,
  Edit02Icon as H_Edit02Icon,
  EqualSignIcon as H_EqualSignIcon,
  File02Icon as H_File02Icon,
  Files01Icon as H_Files01Icon,
  Fire02Icon as H_Fire02Icon,
  Folder02Icon as H_Folder02Icon,
  GhostIcon as H_GhostIcon,
  Globe02Icon as H_Globe02Icon,
  Gps01Icon as H_Gps01Icon,
  GripVerticalIcon as H_GripVerticalIcon,
  HandHelpingIcon as H_HandHelpingIcon,
  HandshakeIcon as H_HandshakeIcon,
  HelpCircleIcon as H_HelpCircleIcon,
  HourglassIcon as H_HourglassIcon,
  InformationCircleIcon as H_InformationCircleIcon,
  Link01Icon as H_Link01Icon,
  LinkSquare02Icon as H_LinkSquare02Icon,
  Loading03Icon as H_Loading03Icon,
  Logout02Icon as H_Logout02Icon,
  Mail01Icon as H_Mail01Icon,
  MinusSignIcon as H_MinusSignIcon,
  MoreHorizontalIcon as H_MoreHorizontalIcon,
  Notification03Icon as H_Notification03Icon,
  PercentIcon as H_PercentIcon,
  Plug01Icon as H_Plug01Icon,
  PlusSignIcon as H_PlusSignIcon,
  RadioButtonIcon as H_RadioButtonIcon,
  RefreshIcon as H_RefreshIcon,
  RotateLeft01Icon as H_RotateLeft01Icon,
  ScrollTextIcon as H_ScrollTextIcon,
  Search01Icon as H_Search01Icon,
  SearchRemoveIcon as H_SearchRemoveIcon,
  Settings01Icon as H_Settings01Icon,
  ShieldCheckIcon as H_ShieldCheckIcon,
  SidebarLeftIcon as H_SidebarLeftIcon,
  SlidersHorizontalIcon as H_SlidersHorizontalIcon,
  SparklesIcon as H_SparklesIcon,
  StickyNote02Icon as H_StickyNote02Icon,
  Tick02Icon as H_Tick02Icon,
  UnfoldMoreIcon as H_UnfoldMoreIcon,
  UnplugIcon as H_UnplugIcon,
  Upload02Icon as H_Upload02Icon,
  UserEdit01Icon as H_UserEdit01Icon,
  UserGroupIcon as H_UserGroupIcon,
  ViewIcon as H_ViewIcon,
} from "@hugeicons/core-free-icons"

/**
 * LOS ÍCONOS DE LA APP (Juan, 28-dic-2026: todos de Hugeicons, https://hugeicons.com, versión gratuita, licencia MIT).
 * Un solo sitio decide qué ícono va para cada caso: se importan desde aquí (`@/components/icons`) y nunca de `@hugeicons/*` directamente.
 * Los nombres son los que ya usaba la app (los de lucide) para no tocar cada pantalla; el ícono real se elige en `ICONS`.
 * Tamaño y color salen de las clases (`size-4`, `text-muted-foreground`) como antes.
 */
export type AppIconProps = Omit<ComponentProps<typeof HugeiconsIcon>, "icon" | "altIcon" | "strokeWidth"> & { strokeWidth?: number | string }
export type AppIcon = ((props: AppIconProps) => React.JSX.Element) & { displayName?: string }
type Glyph = ComponentProps<typeof HugeiconsIcon>["icon"]
const make = (icon: Glyph, label: string): AppIcon => {
  const Icon: AppIcon = (props: AppIconProps) => <HugeiconsIcon icon={icon} data-glyph={label} {...props} strokeWidth={props.strokeWidth === undefined ? undefined : Number(props.strokeWidth)} />
  Icon.displayName = label
  return Icon
}

export const AlertCircleIcon = make(H_AlertCircleIcon, "AlertCircleIcon")
export const CircleAlertIcon = make(H_AlertCircleIcon, "CircleAlertIcon")
export const AlertTriangleIcon = make(H_Alert02Icon, "AlertTriangleIcon")
export const TriangleAlertIcon = make(H_Alert02Icon, "TriangleAlertIcon")
export const ArrowDownIcon = make(H_ArrowDown02Icon, "ArrowDownIcon")
export const ArrowUpIcon = make(H_ArrowUp02Icon, "ArrowUpIcon")
export const ArrowLeftIcon = make(H_ArrowLeft02Icon, "ArrowLeftIcon")
export const ArrowRightIcon = make(H_ArrowRight02Icon, "ArrowRightIcon")
export const BellIcon = make(H_Notification03Icon, "BellIcon")
export const BellRingIcon = make(H_BellRingIcon, "BellRingIcon")
export const BookmarkIcon = make(H_Bookmark02Icon, "BookmarkIcon")
export const BrainIcon = make(H_Brain02Icon, "BrainIcon")
export const BriefcaseBusinessIcon = make(H_Briefcase02Icon, "BriefcaseBusinessIcon")
export const Building2Icon = make(H_Building03Icon, "Building2Icon")
export const CalendarClockIcon = make(H_CalendarClockIcon, "CalendarClockIcon")
export const CalendarIcon = make(H_Calendar03Icon, "CalendarIcon")
export const CheckIcon = make(H_Tick02Icon, "CheckIcon")
export const ChevronDownIcon = make(H_ArrowDown01Icon, "ChevronDownIcon")
export const ChevronUpIcon = make(H_ArrowUp01Icon, "ChevronUpIcon")
export const ChevronLeftIcon = make(H_ArrowLeft01Icon, "ChevronLeftIcon")
export const ChevronRightIcon = make(H_ArrowRight01Icon, "ChevronRightIcon")
export const ChevronsUpDownIcon = make(H_UnfoldMoreIcon, "ChevronsUpDownIcon")
export const CircleCheckIcon = make(H_CheckmarkCircle02Icon, "CircleCheckIcon")
export const CircleDotIcon = make(H_RadioButtonIcon, "CircleDotIcon")
export const CircleIcon = make(H_CircleIcon, "CircleIcon")
export const CircleHelpIcon = make(H_HelpCircleIcon, "CircleHelpIcon")
export const CircleXIcon = make(H_CancelCircleIcon, "CircleXIcon")
export const OctagonXIcon = make(H_CancelCircleIcon, "OctagonXIcon")
export const ClipboardPasteIcon = make(H_ClipboardPasteIcon, "ClipboardPasteIcon")
export const CopyIcon = make(H_Copy01Icon, "CopyIcon")
export const CornerDownLeftIcon = make(H_CornerDownLeftIcon, "CornerDownLeftIcon")
export const DownloadIcon = make(H_Download02Icon, "DownloadIcon")
export const UploadIcon = make(H_Upload02Icon, "UploadIcon")
export const EllipsisIcon = make(H_MoreHorizontalIcon, "EllipsisIcon")
export const MoreHorizontalIcon = make(H_MoreHorizontalIcon, "MoreHorizontalIcon")
export const EqualIcon = make(H_EqualSignIcon, "EqualIcon")
export const ExternalLinkIcon = make(H_LinkSquare02Icon, "ExternalLinkIcon")
export const EyeIcon = make(H_ViewIcon, "EyeIcon")
export const FileStackIcon = make(H_Files01Icon, "FileStackIcon")
export const FileTextIcon = make(H_File02Icon, "FileTextIcon")
export const FlameIcon = make(H_Fire02Icon, "FlameIcon")
export const FolderIcon = make(H_Folder02Icon, "FolderIcon")
export const GhostIcon = make(H_GhostIcon, "GhostIcon")
export const GlobeIcon = make(H_Globe02Icon, "GlobeIcon")
export const GripVerticalIcon = make(H_GripVerticalIcon, "GripVerticalIcon")
export const HandHelpingIcon = make(H_HandHelpingIcon, "HandHelpingIcon")
export const HandshakeIcon = make(H_HandshakeIcon, "HandshakeIcon")
export const HourglassIcon = make(H_HourglassIcon, "HourglassIcon")
export const InfoIcon = make(H_InformationCircleIcon, "InfoIcon")
export const LinkIcon = make(H_Link01Icon, "LinkIcon")
export const Loader2Icon = make(H_Loading03Icon, "Loader2Icon")
export const LocateFixedIcon = make(H_Gps01Icon, "LocateFixedIcon")
export const LogOutIcon = make(H_Logout02Icon, "LogOutIcon")
export const MailIcon = make(H_Mail01Icon, "MailIcon")
export const MinusIcon = make(H_MinusSignIcon, "MinusIcon")
export const PlusIcon = make(H_PlusSignIcon, "PlusIcon")
export const PanelLeftIcon = make(H_SidebarLeftIcon, "PanelLeftIcon")
export const PencilIcon = make(H_Edit02Icon, "PencilIcon")
export const PencilLineIcon = make(H_Edit01Icon, "PencilLineIcon")
export const PercentIcon = make(H_PercentIcon, "PercentIcon")
export const PlugIcon = make(H_Plug01Icon, "PlugIcon")
export const UnplugIcon = make(H_UnplugIcon, "UnplugIcon")
export const RefreshCwIcon = make(H_RefreshIcon, "RefreshCwIcon")
export const RotateCcwIcon = make(H_RotateLeft01Icon, "RotateCcwIcon")
export const Undo2Icon = make(H_ArrowTurnBackwardIcon, "Undo2Icon")
export const ScrollTextIcon = make(H_ScrollTextIcon, "ScrollTextIcon")
export const SearchIcon = make(H_Search01Icon, "SearchIcon")
export const SearchXIcon = make(H_SearchRemoveIcon, "SearchXIcon")
export const SettingsIcon = make(H_Settings01Icon, "SettingsIcon")
export const ShieldCheckIcon = make(H_ShieldCheckIcon, "ShieldCheckIcon")
export const SlidersHorizontalIcon = make(H_SlidersHorizontalIcon, "SlidersHorizontalIcon")
export const SparklesIcon = make(H_SparklesIcon, "SparklesIcon")
export const StickyNoteIcon = make(H_StickyNote02Icon, "StickyNoteIcon")
export const Trash2Icon = make(H_Delete02Icon, "Trash2Icon")
export const UserRoundPenIcon = make(H_UserEdit01Icon, "UserRoundPenIcon")
export const UsersIcon = make(H_UserGroupIcon, "UsersIcon")
export const XIcon = make(H_Cancel01Icon, "XIcon")
