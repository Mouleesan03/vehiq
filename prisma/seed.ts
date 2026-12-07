import { PrismaClient, type VehicleType } from "@prisma/client";

const db = new PrismaClient();

const bikes: { display: string; name: string; phone: string; type?: VehicleType }[] = [
  { display: "WP BAB-1234", name: "Kasun Perera", phone: "+94771234567" },
  { display: "WP BCD-5678", name: "Nimal Silva", phone: "+94712345678" },
  { display: "CP BEF-4321", name: "Ruwan Jayasinghe", phone: "+94763456789" },
  { display: "SP BGH-9087", name: "Tharindu Fernando", phone: "+94754567890" },
  { display: "WP BJK-2468", name: "Sajith Kumara", phone: "+94785678901" },
  { display: "NW BLM-1357", name: "Dilshan Wickramasinghe", phone: "+94706789012" },
  { display: "WP BNP-8642", name: "Mohamed Rizwan", phone: "+94777890123" },
  { display: "UP BQR-7531", name: "Pradeep Bandara", phone: "+94718901234" },
  { display: "EP BST-1122", name: "Suresh Kumar", phone: "+94769012345" },
  { display: "WP BUV-3344", name: "Chamara Rathnayake", phone: "+94740123456" },
];

const normalize = (s: string) => s.toUpperCase().replace(/[\s\-–—_.·/]+/g, "");

async function main() {
  for (const b of bikes) {
    const vehicleNumber = normalize(b.display);
    await db.vehicle.upsert({
      where: { vehicleNumber },
      update: {},
      create: {
        vehicleNumber,
        displayNumber: b.display,
        customerName: b.name,
        phone: b.phone,
        vehicleType: b.type ?? "BIKE",
      },
    });
  }
  console.log(`Seeded ${bikes.length} bikes.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
