import { CategoryGrid } from "../components/CategoryGrid";
import { FaqSection } from "../components/FaqSection";
import { HeroSection } from "../components/HeroSection";
import { MetricsStrip } from "../components/MetricsStrip";
import { NetworkSection } from "../components/NetworkSection";
import { ProductShelf } from "../components/ProductShelf";
import { QualityShowcase } from "../components/QualityShowcase";
import { TestimonialsSection } from "../components/TestimonialsSection";
import { useGetSectionsQuery } from "../store/shopApi";

export function HomePage() {
  const sectionsQ = useGetSectionsQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  const sections = sectionsQ.data ?? [];

  return (
    <div className="flex flex-col bg-m3-surface">
      <div className="order-1">
        <HeroSection />
      </div>

      {/* Desktop editorial sections hidden on mobile so mobile flows Hero -> Categories -> Products -> Testimonials */}
      <div className="hidden md:order-2 md:block">
        <MetricsStrip />
      </div>
      <div className="hidden md:order-3 md:block">
        <QualityShowcase />
      </div>
      <div className="hidden md:order-4 md:block">
        <NetworkSection />
      </div>

      <div className="order-2 md:order-5">
        <CategoryGrid />
      </div>

      {sections.length > 0 && (
        <div className="order-3 space-y-2 py-2 sm:space-y-4 sm:py-5 md:order-6">
          {sections.map((shelf) => (
            <ProductShelf key={shelf._id || shelf.id} shelf={shelf} />
          ))}
        </div>
      )}

      <div className="order-4 md:order-7">
        <TestimonialsSection />
      </div>
      <div className="order-5 md:order-8">
        <FaqSection />
      </div>
    </div>
  );
}
