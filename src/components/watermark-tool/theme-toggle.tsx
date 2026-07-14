"use client"

import { Moon, Sun } from "lucide-react"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"

type ThemeMode = "light" | "dark"

const storageKey = "wtr-theme"

export function ThemeToggle() {
  useEffect(() => {
    applyTheme(getBrowserTheme())
  }, [])

  function handleToggle() {
    const nextTheme = document.documentElement.classList.contains("dark") ? "light" : "dark"
    applyTheme(nextTheme)
    window.localStorage.setItem(storageKey, nextTheme)
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={handleToggle}
      aria-label="切换明暗主题"
    >
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
    </Button>
  )
}

function applyTheme(theme: ThemeMode) {
  document.documentElement.classList.toggle("dark", theme === "dark")
}

function getBrowserTheme(): ThemeMode {
  const storedTheme = window.localStorage.getItem(storageKey)

  if (storedTheme === "dark" || storedTheme === "light") {
    return storedTheme
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}
