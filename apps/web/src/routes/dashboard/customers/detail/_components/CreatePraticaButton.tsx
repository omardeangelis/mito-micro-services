import { useLocation } from "react-router"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useRouter } from "@/lib/navigation"

export const CreatePraticaTooltipButton = ({
  children,
  disabled,
  id,
}: {
  children: React.ReactNode
  disabled: boolean
  id: string
}) => {
  const navigate = useRouter()
  // The list the user came from goes along, and back (AC4)
  const { state } = useLocation() as { state: unknown }
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            disabled={disabled}
            variant={(disabled && "disabled") || "default"}
            onClick={() =>
              navigate.replace(`/dashboard/customers/${id}/connect`, { state })
            }
          >
            {children}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-sm">
            {disabled
              ? "Puoi aggiungere una pratica solo se il cliente ha uno stato di caricato o erogato"
              : "Aggiungi una pratica"}
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
