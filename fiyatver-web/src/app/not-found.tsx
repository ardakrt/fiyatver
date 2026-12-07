import Link from "next/link"
import { HomeIcon, CompassIcon } from "lucide-react"
import { Empty, EmptyTitle, EmptyDescription, EmptyAction } from "@/components/ui/empty"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden">
      <Empty className="min-h-0">
        <div className="space-y-2 text-center">
          <EmptyTitle className="mask-b-from-20% mask-b-to-80% font-extrabold text-9xl">
            404
          </EmptyTitle>
          <EmptyDescription className="-mt-8 text-nowrap text-foreground/80">
            Aradığınız sayfa taşınmış olabilir <br />
            veya mevcut değil.
          </EmptyDescription>
        </div>

        <EmptyAction>
          <Button asChild>
            <Link href="/">
              <HomeIcon className="size-4 mr-2" data-icon="inline-start" />
              Ana Sayfa
            </Link>
          </Button>

          <Button asChild variant="outline">
            <Link href="/markalar">
              <CompassIcon className="size-4 mr-2" data-icon="inline-start" />
              Markaları Keşfet
            </Link>
          </Button>
        </EmptyAction>
      </Empty>
    </div>
  )
}
