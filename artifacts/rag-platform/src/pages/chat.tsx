import { useState, useRef, useEffect } from "react";
import { 
  useGetChatHistory, 
  useSendChatMessage,
  getGetChatHistoryQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Send, Bot, User, FileText, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";

export default function Chat() {
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});

  const { data: history, isLoading: historyLoading } = useGetChatHistory({
    query: { queryKey: getGetChatHistoryQueryKey() }
  });

  const sendMutation = useSendChatMessage({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChatHistoryQueryKey() });
      },
    }
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, sendMutation.isPending]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sendMutation.isPending) return;

    // Optimistically update UI or just let the loading state show
    sendMutation.mutate({ data: { message: input.trim() } });
    setInput("");
  };

  const toggleSource = (msgId: number) => {
    setExpandedSources(prev => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  return (
    <div className="h-[calc(100vh-6rem)] md:h-[calc(100vh-4rem)] flex flex-col bg-card border rounded-lg overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b bg-card flex justify-between items-center z-10">
        <div>
          <h2 className="font-semibold flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500"></div>
            Atlas RAG Assistant
          </h2>
          <p className="text-xs text-muted-foreground">Truy vấn trên cơ sở tri thức nội bộ</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-muted/30" ref={scrollRef}>
        {historyLoading ? (
          <div className="space-y-6">
            <div className="flex justify-end">
              <Skeleton className="h-12 w-2/3 md:w-1/2 rounded-2xl rounded-tr-sm" />
            </div>
            <div className="flex justify-start">
              <div className="flex gap-3 w-full">
                <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                <Skeleton className="h-24 w-3/4 md:w-2/3 rounded-2xl rounded-tl-sm" />
              </div>
            </div>
          </div>
        ) : history?.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center text-primary">
              <Bot size={32} />
            </div>
            <h3 className="text-xl font-medium">Hệ thống sẵn sàng</h3>
            <p className="text-muted-foreground">
              Đặt câu hỏi về các tài liệu nội bộ đã được lập chỉ mục. Trợ lý sẽ tìm kiếm thông tin và trích dẫn nguồn cụ thể.
            </p>
            <div className="flex flex-col gap-2 w-full mt-8">
              {["Chính sách bảo mật dữ liệu nhân viên là gì?", "Quy trình xử lý sự cố mạng?", "Hướng dẫn xin nghỉ phép?"].map(suggestion => (
                <Button 
                  key={suggestion} 
                  variant="outline" 
                  className="justify-start text-left h-auto py-3 px-4"
                  onClick={() => setInput(suggestion)}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {history?.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex gap-3 max-w-[85%] md:max-w-[75%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  
                  {/* Avatar */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1
                    ${msg.role === 'user' ? 'bg-secondary text-secondary-foreground' : 'bg-primary text-primary-foreground'}`}
                  >
                    {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </div>

                  {/* Message Content */}
                  <div className="flex flex-col gap-1 w-full min-w-0">
                    <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap
                      ${msg.role === 'user' 
                        ? 'bg-foreground text-background rounded-tr-sm' 
                        : 'bg-card border shadow-sm rounded-tl-sm'}`}
                    >
                      {msg.content}
                    </div>
                    
                    {/* Timestamp */}
                    <div className={`text-[10px] text-muted-foreground flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {format(new Date(msg.createdAt), 'HH:mm', { locale: vi })}
                      {msg.latencyMs && ` • ${msg.latencyMs}ms`}
                    </div>

                    {/* Citations / Sources */}
                    {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2">
                        <Collapsible 
                          open={expandedSources[msg.id]} 
                          onOpenChange={() => toggleSource(msg.id)}
                          className="w-full"
                        >
                          <CollapsibleTrigger asChild>
                            <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 w-auto">
                              <FileText size={12} />
                              {msg.sources.length} Nguồn trích dẫn
                              {expandedSources[msg.id] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                            </Button>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="mt-2 space-y-2">
                            {msg.sources.map((source, idx) => (
                              <div key={idx} className="bg-card border rounded-md p-3 text-xs shadow-sm">
                                <div className="flex items-center gap-2 mb-1.5 font-medium text-primary">
                                  <FileText size={12} />
                                  <span className="truncate">{source.filename}</span>
                                  <Badge variant="secondary" className="text-[9px] px-1 h-4 ml-auto">Chunk {source.chunkIndex}</Badge>
                                </div>
                                <p className="text-muted-foreground italic border-l-2 border-primary/30 pl-2 py-0.5 my-1 line-clamp-3 hover:line-clamp-none transition-all">
                                  "{source.snippet}"
                                </p>
                              </div>
                            ))}
                          </CollapsibleContent>
                        </Collapsible>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            
            {/* Loading Indicator */}
            {sendMutation.isPending && (
              <div className="flex justify-start">
                <div className="flex gap-3 max-w-[75%]">
                  <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-1">
                    <Bot size={16} />
                  </div>
                  <div className="bg-card border shadow-sm rounded-2xl rounded-tl-sm px-4 py-4 flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:0.2s]"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:0.4s]"></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="p-4 bg-card border-t z-10">
        <form onSubmit={handleSend} className="flex gap-2 max-w-4xl mx-auto">
          <Input 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nhập câu hỏi của bạn..."
            className="flex-1 bg-background"
            disabled={sendMutation.isPending}
            autoFocus
          />
          <Button type="submit" disabled={!input.trim() || sendMutation.isPending}>
            {sendMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className="mr-2" />}
            {sendMutation.isPending ? "" : "Gửi"}
          </Button>
        </form>
      </div>
    </div>
  );
}