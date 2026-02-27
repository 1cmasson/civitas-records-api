"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { api, type ResearchTaskInput, type Domain, type EntityType } from "@/lib/api";
import { Loader2 } from "lucide-react";

const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: "person", label: "Person" },
  { value: "organization", label: "Organization" },
  { value: "committee", label: "Committee" },
];

const DOMAINS: { value: Domain; label: string }[] = [
  { value: "contributions", label: "Campaign Contributions" },
  { value: "contracts", label: "Government Contracts" },
  { value: "budgets", label: "Budgets" },
  { value: "elections", label: "Elections" },
  { value: "employment", label: "Public Employment" },
  { value: "meetings", label: "Meeting Records" },
];

interface CreateTaskFormProps {
  open: boolean;
  onClose: () => void;
  onCreated: (taskId: string) => void;
}

export function CreateTaskForm({ open, onClose, onCreated }: CreateTaskFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [entityType, setEntityType] = useState<EntityType>("person");
  const [entityName, setEntityName] = useState("");
  const [domains, setDomains] = useState<Domain[]>(["contributions"]);
  const [state, setState] = useState("");
  const [county, setCounty] = useState("");
  const [city, setCity] = useState("");

  const toggleDomain = (domain: Domain) => {
    setDomains((prev) =>
      prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const input: ResearchTaskInput = {
        query,
        domains,
        ...(entityName && { entity: { type: entityType, name: entityName } }),
        ...((state || county || city) && {
          region: {
            ...(state && { state }),
            ...(county && { county }),
            ...(city && { city }),
          },
        }),
      };

      const { taskId } = await api.createTask(input);
      onCreated(taskId);
      onClose();
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setQuery("");
    setEntityType("person");
    setEntityName("");
    setDomains(["contributions"]);
    setState("");
    setCounty("");
    setCity("");
    setError(null);
  };

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogHeader>
        <DialogTitle>New Research Task</DialogTitle>
        <DialogDescription>
          Describe what civic data you want to find. The AI agents will research it autonomously.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Query */}
        <div className="space-y-2">
          <Label htmlFor="query">Research Query *</Label>
          <Textarea
            id="query"
            placeholder="e.g., Get campaign contributions for Miguel Angel Gabela in Doral, FL"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            required
            rows={3}
          />
        </div>

        {/* Entity */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="entityType">Entity Type</Label>
            <Select
              id="entityType"
              options={ENTITY_TYPES}
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as EntityType)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="entityName">Entity Name</Label>
            <Input
              id="entityName"
              placeholder="e.g., Miguel Angel Gabela"
              value={entityName}
              onChange={(e) => setEntityName(e.target.value)}
            />
          </div>
        </div>

        {/* Domains */}
        <div className="space-y-2">
          <Label>Data Domains</Label>
          <div className="grid grid-cols-2 gap-2">
            {DOMAINS.map((d) => (
              <Checkbox
                key={d.value}
                label={d.label}
                checked={domains.includes(d.value)}
                onChange={() => toggleDomain(d.value)}
              />
            ))}
          </div>
        </div>

        {/* Region */}
        <div className="space-y-2">
          <Label>Region</Label>
          <div className="grid grid-cols-3 gap-3">
            <Input
              placeholder="State (e.g., FL)"
              value={state}
              onChange={(e) => setState(e.target.value)}
            />
            <Input
              placeholder="County"
              value={county}
              onChange={(e) => setCounty(e.target.value)}
            />
            <Input
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || !query.trim()}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Task
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
