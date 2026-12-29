import SwiftUI
import SwiftData

@main
struct KublyApp: App {
    var body: some Scene {
        WindowGroup { RootView().tint(.indigo) }
            .modelContainer(for: [Box.self, Item.self])
    }
}

struct RootView: View {
    @Query private var boxes: [Box]
    @State private var opened: Box?
    var body: some View {
        TabView {
            HomeView().tabItem { Label("Home", systemImage: "house") }
            BoxListView().tabItem { Label("Contenitori", systemImage: "shippingbox") }
            VaultView().tabItem { Label("Preziosi", systemImage: "lock") }
        }
        // QR delle etichette: kubly://BOX-01
        .onOpenURL { url in
            opened = boxes.first { $0.code.caseInsensitiveCompare(url.host() ?? "") == .orderedSame }
        }
        .sheet(item: $opened) { box in NavigationStack { BoxDetailView(box: box) } }
    }
}
