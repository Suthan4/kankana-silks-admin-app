import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, ReceiptText, ShieldCheck } from "lucide-react";
import { toast } from "react-hot-toast";
import { MainLayout } from "@/components/layouts/mainLayout";
import apiClient from "@/lib/api/api.base.service";

interface GstSetting {
  id: number;
  gstEnabled: boolean;
  gstRate: number | string;
}

export default function GstSettingsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["gst-settings"],
    queryFn: async () => {
      const response = await apiClient.get("/admin/gst-settings");
      return response.data.data as GstSetting;
    },
  });

  const save = useMutation({
    mutationFn: async (setting: GstSetting) => {
      const response = await apiClient.put("/admin/gst-settings", {
        gstEnabled: setting.gstEnabled,
        gstRate: Number(setting.gstRate),
      });
      return response.data.data as GstSetting;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["gst-settings"], saved);
      toast.success(saved.gstEnabled ? "GST settings enabled and saved." : "GST disabled. Product prices remain unchanged.");
    },
    onError: () => toast.error("Could not save GST settings. Please try again."),
  });

  const update = (patch: Partial<GstSetting>) => {
    queryClient.setQueryData<GstSetting>(["gst-settings"], (current) =>
      current ? { ...current, ...patch } : current,
    );
  };

  return (
    <MainLayout>
      <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
        <header className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><ReceiptText className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">GST settings</h1>
            <p className="mt-1 text-sm text-slate-600">One global setting controls GST for every saree and every checkout. Individual product edits are not required.</p>
          </div>
        </header>

        {query.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-slate-600"><Loader2 className="h-5 w-5 animate-spin" /> Loading GST settings…</div>
        ) : query.isError || !query.data ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">GST settings could not be loaded. Refresh the page and try again.</div>
        ) : (
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold text-slate-900">Apply GST to checkout</h2>
                <p className="mt-1 text-sm text-slate-500">Disabled by default. When disabled, no additional GST is added to the selling price or payment total.</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={query.data.gstEnabled}
                  onChange={(event) => update({ gstEnabled: event.target.checked })}
                  className="h-5 w-5 accent-indigo-600"
                />
                <span className="text-sm font-semibold text-slate-800">{query.data.gstEnabled ? "Enabled" : "Disabled"}</span>
              </label>
            </div>

            <div className={query.data.gstEnabled ? "" : "opacity-50"}>
              <label htmlFor="gst-rate" className="block text-sm font-medium text-slate-700">GST rate (%)</label>
              <input
                id="gst-rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={query.data.gstRate}
                disabled={!query.data.gstEnabled}
                onChange={(event) => update({ gstRate: event.target.value })}
                className="mt-2 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed"
              />
              <p className="mt-1 text-xs text-slate-500">The configured rate is applied centrally to all orders. The default stored rate is 5% but it is not charged while GST is disabled.</p>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span>Changes apply to new order previews and payment sessions. Existing orders and invoices are not recalculated.</span>
            </div>

            <button
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate(query.data!)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save GST settings
            </button>
          </section>
        )}
      </main>
    </MainLayout>
  );
}
