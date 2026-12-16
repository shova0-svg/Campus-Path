import { useEffect, useState, type ChangeEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, AlertTriangle, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { PageFrame } from "@/components/shell/PageFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { parseStudent, STUDENT_KEY } from "@/lib/student";
import { createProduct, deleteShopImages, uploadShopImages } from "@/lib/repo/shop";
import { safeGet } from "@/lib/storage";
import {
  effectiveImageCount,
  isValidBdPhone,
  looksLikeTestTitle,
  MAX_IMAGES,
  SHOP_CATEGORIES,
  SHOP_CONDITIONS,
  TEST_TITLE_WARNING,
  validateProduct,
  type ShopCategory,
  type ShopCondition,
} from "@/lib/shop";
import { currentShopInstitute } from "@/lib/shop-scope";
import { getProduct, updateProduct } from "@/lib/repo/shop";

export const Route = createFileRoute("/shop/new")({
  head: () => ({ meta: [{ title: "Sell an item — Campus Path" }] }),
  validateSearch: (search: Record<string, unknown>): { edit?: string } => {
    const edit = search["edit"];
    return typeof edit === "string" ? { edit } : {};
  },
  component: NewProduct,
});

type ImageItem = { key: string; preview: string; file: File };

function NewProduct() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  // Edit mode is opt-in via ?edit=<productId>.
  const search = Route.useSearch();
  const edit = search.edit;
  const profile = typeof window === "undefined" ? null : parseStudent(safeGet(STUDENT_KEY));
  const isEdit = Boolean(edit);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ShopCategory | "">("");
  const [condition, setCondition] = useState<ShopCondition | "">("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [pickupLocation, setPickupLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactWhatsapp, setContactWhatsapp] = useState("");
  const [negotiable, setNegotiable] = useState(false);
  const [department, setDepartment] = useState(profile?.department ?? "");
  const [semester, setSemester] = useState(profile ? String(profile.semester) : "");
  const [images, setImages] = useState<ImageItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [loadingProduct, setLoadingProduct] = useState(false);

  // A gentle nudge, never a block: the seller may legitimately list an item
  // whose name contains "test" or "demo".
  const titleLooksLikeTest = looksLikeTestTitle(title);

  useEffect(() => {
    if (!authLoading && !user) window.location.replace("/auth?next=/shop/new");
  }, [authLoading, user]);

  // Edit mode: load the seller's own listing and prefill the form.
  useEffect(() => {
    if (!edit || !user) return;
    let active = true;
    setLoadingProduct(true);
    void getProduct(edit)
      .then((p) => {
        if (!active || !p || p.sellerId !== user.id) return;
        setTitle(p.title);
        setDescription(p.description);
        setCategory(p.category);
        setCondition(p.condition);
        setPrice(String(p.price));
        setQuantity(String(p.quantity));
        setPickupLocation(p.pickupLocation ?? "");
        setContactPhone(p.contactPhone ?? "");
        setContactWhatsapp(p.contactWhatsapp ?? "");
        setNegotiable(p.isNegotiable);
        setDepartment(p.department ?? "");
        setSemester(p.semester != null ? String(p.semester) : "");
        setExistingImages(p.images);
      })
      .catch(() => {
        if (active) setError("আইটেমটি লোড করা যায়নি / Could not load the item");
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [edit, user]);

  useEffect(
    () => () => {
      images.forEach((i) => URL.revokeObjectURL(i.preview));
    },
    [images],
  );

  function pickImages(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? [])
      .slice(0, MAX_IMAGES - images.length)
      .map((file) => ({ key: crypto.randomUUID(), preview: URL.createObjectURL(file), file }));
    setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
    e.target.value = "";
  }

  function removeImage(index: number) {
    setImages((prev) => {
      const item = prev[index];
      if (item) URL.revokeObjectURL(item.preview);
      return prev.filter((_, i) => i !== index);
    });
  }

  function setCover(index: number) {
    setImages((prev) => {
      if (!prev[index]) return prev;
      return [prev[index]!, ...prev.filter((_, i) => i !== index)];
    });
  }

  async function submit() {
    if (!user) return;
    const qty = Number(quantity);
    // In edit mode the already-stored photos live in `existingImages` while
    // `images` holds only newly picked files. Validation must count the
    // effective total, otherwise editing a listing that already has a photo
    // fails with "1-5 images" and the seller can never save without re-uploading.
    const imageTotal = effectiveImageCount(isEdit ? existingImages.length : 0, images.length);
    const check = validateProduct({
      title,
      description,
      category,
      condition,
      price,
      isNegotiable: negotiable,
      images: Array.from({ length: imageTotal }, () => "pending"),
      quantity: qty,
      department,
      pickupLocation,
      ...(semester ? { semester: Number(semester) } : {}),
    });
    if (Object.keys(check).length > 0) {
      setError(Object.values(check)[0] ?? "");
      return;
    }
    if (!isValidBdPhone(contactPhone)) {
      setError("017XXXXXXXX ফরম্যাটে ফোন দিন / Enter a valid BD phone number");
      return;
    }
    if (contactWhatsapp && !isValidBdPhone(contactWhatsapp)) {
      setError("সঠিক WhatsApp নম্বর দিন / Enter a valid WhatsApp number");
      return;
    }
    setBusy(true);
    setError("");
    let uploaded: string[] = [];
    try {
      if (isEdit && edit) {
        // Keep the already-stored images; only newly picked files are uploaded.
        uploaded = images.length
          ? await uploadShopImages(
              user.id,
              images.map((i) => i.file),
            )
          : [];
        const product = await updateProduct(edit, {
          title: title.trim(),
          description: description.trim(),
          category: category as ShopCategory,
          condition: condition as ShopCondition,
          price,
          isNegotiable: negotiable,
          images: [...existingImages, ...uploaded].slice(0, MAX_IMAGES),
          quantity: qty,
          department,
          pickupLocation,
          contactPhone,
          ...(contactWhatsapp ? { contactWhatsapp } : {}),
          ...(semester ? { semester: Number(semester) } : {}),
        });
        toast.success("Saved / সংরক্ষিত হয়েছে");
        await navigate({ to: "/shop/my" });
        return;
      }
      uploaded = images.length
        ? await uploadShopImages(
            user.id,
            images.map((i) => i.file),
          )
        : [];
      const product = await createProduct({
        sellerId: user.id,
        instituteId: currentShopInstitute(),
        title: title.trim(),
        description: description.trim(),
        category: category as ShopCategory,
        condition: condition as ShopCondition,
        price,
        isNegotiable: negotiable,
        images: uploaded,
        quantity: qty,
        department,
        pickupLocation,
        contactPhone,
        ...(contactWhatsapp ? { contactWhatsapp } : {}),
        ...(semester ? { semester: Number(semester) } : {}),
      });
      toast.success("Posted / আইটেম পোস্ট হয়েছে");
      await navigate({ to: "/shop/$productId", params: { productId: product.id } });
    } catch (e) {
      if (uploaded.length) await deleteShopImages(uploaded).catch(() => {});
      const message = e instanceof Error ? e.message : "";
      setError(
        /Max 10 active|Max 30 active|Max 10 new listings/i.test(message)
          ? "সর্বোচ্চ লিস্টিং সীমা শেষ — কিছু আইটেম বাদ দিন / Listing limit reached"
          : /row-level security|permission|banned/i.test(message)
            ? "পোস্ট করা যাবে না — অ্যাডমিনের সাথে যোগাযোগ করুন / Posting not allowed"
            : /upload|image|ছবি/i.test(message)
              ? "ছবি আপলোড ব্যর্থ — ফর্ম রেখে আবার চেষ্টা করুন / Image upload failed — please retry"
              : "পোস্ট করা যায় ni — আবার চেষ্টা করুন / Could not post — please retry",
      );
    } finally {
      setBusy(false);
    }
  }

  if (authLoading || !user) {
    return (
      <div className="bg-desk grid min-h-dvh place-items-center pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <PageFrame>
      <div className="w-full space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
            <Link to="/shop">
              <ArrowLeft /> <span className="hidden sm:inline">Shop</span>
              <span className="sr-only sm:hidden">Back to shop</span>
            </Link>
          </Button>
          <h1 className="ml-auto text-xs font-semibold text-primary">
            {isEdit ? "Edit item / আইটেম সম্পাদনা" : "Add product / আইটেম যোগ করুন"}
          </h1>
        </div>

        <section className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
          <div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <label htmlFor="shop-title">Title / শিরোনাম</label>
              <span>{title.length}/100</span>
            </div>
            <Input
              id="shop-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              className="mt-1 h-11 rounded-xl"
              placeholder="e.g. Physics book, class 11"
              aria-describedby={titleLooksLikeTest ? "shop-title-warning" : undefined}
            />
            {titleLooksLikeTest && (
              <p
                id="shop-title-warning"
                role="status"
                className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-amber-600 dark:text-amber-400"
              >
                <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                <span>{TEST_TITLE_WARNING}</span>
              </p>
            )}
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <label htmlFor="shop-desc">Description / বিবরণ</label>
              <span>{description.length}/2000</span>
            </div>
            <textarea
              id="shop-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="অবস্থা, ব্যবহার, বইয়ের ক্লাস ইত্যাদি…"
              className="mt-1 w-full rounded-xl border border-input bg-background p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Select value={category} onValueChange={(v) => setCategory(v as ShopCategory)}>
              <SelectTrigger className="h-11 rounded-xl [&>span]:truncate" aria-label="Category">
                <SelectValue placeholder="Category / ক্যাটাগরি" />
              </SelectTrigger>
              <SelectContent>
                {SHOP_CATEGORIES.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={condition} onValueChange={(v) => setCondition(v as ShopCondition)}>
              <SelectTrigger className="h-11 rounded-xl [&>span]:truncate" aria-label="Condition">
                <SelectValue placeholder="Condition / অবস্থা" />
              </SelectTrigger>
              <SelectContent>
                {SHOP_CONDITIONS.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input
              type="number"
              min={0}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              aria-label="Price"
              placeholder="Price ৳ / দাম"
              className="h-11 rounded-xl"
            />
            <Input
              type="number"
              min={0}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-label="Quantity"
              placeholder="Quantity / পরিমাণ"
              className="h-11 rounded-xl"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <label htmlFor="shop-pickup">Pickup on campus / ক্যাম্পাসে পিকআপ</label>
              <span>{pickupLocation.length}/100</span>
            </div>
            <Input
              id="shop-pickup"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value.slice(0, 100))}
              maxLength={100}
              className="mt-1 h-11 rounded-xl"
              placeholder="e.g. Library gate / লাইব্রেরি গেট"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              aria-label="Phone"
              placeholder="Phone / ফোন (01XXXXXXXXX)"
              className="h-11 rounded-xl"
            />
            <Input
              value={contactWhatsapp}
              onChange={(e) => setContactWhatsapp(e.target.value)}
              aria-label="WhatsApp"
              placeholder="WhatsApp (optional)"
              className="h-11 rounded-xl"
            />
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
            />
            Negotiable / দরদাম
          </label>

          <div>
            <p className="text-[10px] text-muted-foreground">
              Photos / ছবি (1–{MAX_IMAGES}) · tap ★ for cover
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {images.map((item, i) => (
                <div
                  key={item.key}
                  className="relative size-20 overflow-hidden rounded-xl border border-border"
                >
                  <img
                    src={item.preview}
                    alt={`Selected ${i + 1}`}
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Set ${i + 1} as cover`}
                    onClick={() => setCover(i)}
                    className="absolute left-1 top-1 rounded-full bg-card/90 p-0.5"
                  >
                    <Star
                      className={`size-3.5 ${i === 0 ? "fill-current text-emerald" : "text-muted-foreground"}`}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove image ${i + 1}`}
                    onClick={() => removeImage(i)}
                    className="absolute right-1 top-1 rounded-full bg-card/90 p-0.5"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              {images.length < MAX_IMAGES && (
                <label className="grid size-20 cursor-pointer place-items-center rounded-xl border border-dashed border-border text-muted-foreground">
                  <ImagePlus className="size-6" />
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={pickImages}
                    className="hidden"
                    aria-label="Choose photos"
                  />
                </label>
              )}
            </div>
          </div>

          {error && <p className="text-[11px] text-destructive">{error}</p>}
          <Button
            variant="emerald"
            className="w-full"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy
              ? isEdit
                ? "Saving…"
                : "Posting…"
              : isEdit
                ? "Save changes / সংরক্ষণ করুন"
                : "Post item / আইটেম পোস্ট করুন"}
          </Button>
          <p className="text-center text-[10px] text-muted-foreground">
            Meet on campus and pay in person — no in-app payment.
          </p>
        </section>
      </div>
    </PageFrame>
  );
}
