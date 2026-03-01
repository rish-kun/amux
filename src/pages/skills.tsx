import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { listSkills, addSkill, removeSkill, toggleSkill, listAgents } from '@/lib/commands';
import { Skill, CreateSkill, Agent } from '@/lib/types';
import { Sparkles, Plus, Search, Trash2, Edit, ToggleLeft, ToggleRight, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function SkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formAgentId, setFormAgentId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [skillsData, agentsData] = await Promise.all([listSkills(), listAgents()]);
      setSkills(skillsData);
      setAgents(agentsData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  function getFilteredSkills() {
    if (!searchQuery.trim()) return skills;
    const query = searchQuery.toLowerCase();
    return skills.filter(
      (skill) =>
        skill.name.toLowerCase().includes(query) ||
        (skill.description?.toLowerCase().includes(query) ?? false) ||
        skill.content.toLowerCase().includes(query)
    );
  }

  function getAgentName(agentId: string | null) {
    if (!agentId) return null;
    const agent = agents.find((a) => a.id === agentId);
    return agent?.display_name ?? null;
  }

  function openCreateDialog() {
    setEditingSkill(null);
    setFormName('');
    setFormDescription('');
    setFormContent('');
    setFormAgentId(null);
    setDialogOpen(true);
  }

  function openEditDialog(skill: Skill) {
    setEditingSkill(skill);
    setFormName(skill.name);
    setFormDescription(skill.description ?? '');
    setFormContent(skill.content);
    setFormAgentId(skill.agent_id);
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!formName.trim() || !formContent.trim()) return;
    try {
      const skillData: CreateSkill = {
        name: formName.trim(),
        description: formDescription.trim() || null,
        content: formContent,
        agent_id: formAgentId,
      };
      if (editingSkill) {
        await addSkill(skillData);
      } else {
        await addSkill(skillData);
      }
      await fetchData();
      setDialogOpen(false);
    } catch (error) {
      console.error('Failed to save skill:', error);
    }
  }

  async function handleDelete(skillId: string) {
    try {
      await removeSkill(skillId);
      await fetchData();
      setDeleteConfirmId(null);
    } catch (error) {
      console.error('Failed to delete skill:', error);
    }
  }

  async function handleToggle(skill: Skill) {
    try {
      await toggleSkill(skill.id, !skill.is_enabled);
      setSkills((prev) =>
        prev.map((s) => (s.id === skill.id ? { ...s, is_enabled: !s.is_enabled } : s))
      );
    } catch (error) {
      console.error('Failed to toggle skill:', error);
    }
  }

  async function handleCopy(content: string) {
    await navigator.clipboard.writeText(content);
  }

  if (loading) {
    return (
      <div className="flex flex-col h-full p-6">
        <div className="flex items-center justify-center h-64">
          <Sparkles className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-6">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Skills</h1>
            <p className="text-sm text-muted-foreground">Reusable prompt templates and custom instructions</p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search skills..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 w-64"
              />
            </div>
            <Button onClick={openCreateDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Add Skill
            </Button>
          </div>
        </div>
      </div>

      {skills.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 gap-4">
          <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center">
            <Sparkles className="w-12 h-12 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-semibold">No skills yet</h2>
          <p className="text-muted-foreground">Create your first skill to get started</p>
          <Button onClick={openCreateDialog}>
            <Plus className="w-4 h-4 mr-2" />
            Add Skill
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {getFilteredSkills().map((skill) => (
            <Card key={skill.id} className="flex flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate">{skill.name}</h3>
                    {skill.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                        {skill.description}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleToggle(skill)}
                    className="ml-2 shrink-0"
                  >
                    {skill.is_enabled ? (
                      <ToggleRight className="w-5 h-5 text-green-500" />
                    ) : (
                      <ToggleLeft className="w-5 h-5 text-muted-foreground" />
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex-1 pb-2">
                <div className="flex gap-2 mb-3">
                  {skill.agent_id ? (
                    <Badge variant="secondary">{getAgentName(skill.agent_id)}</Badge>
                  ) : (
                    <Badge variant="outline">Global</Badge>
                  )}
                </div>
                <pre className="text-xs text-muted-foreground bg-muted p-2 rounded overflow-hidden whitespace-pre-wrap line-clamp-3 font-mono">
                  {skill.content.slice(0, 100)}
                  {skill.content.length > 100 ? '...' : ''}
                </pre>
              </CardContent>
              <Separator />
              <CardFooter className="pt-3 flex justify-between">
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEditDialog(skill)}>
                    <Edit className="w-4 h-4 mr-1" />
                    Edit
                  </Button>
                  {deleteConfirmId === skill.id ? (
                    <div className="flex gap-1">
                      <Button variant="destructive" size="sm" onClick={() => handleDelete(skill.id)}>
                        Confirm
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleteConfirmId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => setDeleteConfirmId(skill.id)}>
                      <Trash2 className="w-4 h-4 mr-1" />
                      Delete
                    </Button>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => handleCopy(skill.content)}>
                  <Copy className="w-4 h-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingSkill ? 'Edit Skill' : 'Create Skill'}</DialogTitle>
            <DialogDescription>
              {editingSkill ? 'Update the skill details below.' : 'Add a new skill to your collection.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label htmlFor="name" className="text-sm font-medium">
                Name *
              </label>
              <Input
                id="name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Skill name"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="description" className="text-sm font-medium">
                Description
              </label>
              <Input
                id="description"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Optional description"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="agent" className="text-sm font-medium">
                Agent Scope
              </label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="justify-start">
                    {formAgentId ? getAgentName(formAgentId) ?? 'Select agent' : 'Global'}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  <DropdownMenuItem onClick={() => setFormAgentId(null)}>Global</DropdownMenuItem>
                  {agents.map((agent) => (
                    <DropdownMenuItem key={agent.id} onClick={() => setFormAgentId(agent.id)}>
                      {agent.display_name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="grid gap-2">
              <label htmlFor="content" className="text-sm font-medium">
                Content *
              </label>
              <Textarea
                id="content"
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Skill content (markdown supported)"
                className="font-mono min-h-[200px]"
              />
            </div>
            {formContent && (
              <div className="grid gap-2">
                <label className="text-sm font-medium">Preview</label>
                <div className="border rounded-md p-4 min-h-[100px] max-h-[200px] overflow-auto bg-muted/50">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{formContent}</ReactMarkdown>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!formName.trim() || !formContent.trim()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
