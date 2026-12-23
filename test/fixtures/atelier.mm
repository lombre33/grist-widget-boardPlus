<map version="freeplane 1.3.0">
  <attribute_registry SHOW_ATTRIBUTES="hide"/>
  <node TEXT="Ouvrir l’atelier d’été" FOLDED="false" ID="ID_2612230001" CREATED="1798016844712" MODIFIED="1798016844712">
    <edge STYLE="horizontal" COLOR="#cccccc"/>
    <hook NAME="MapStyle" zoom="1.00">
      <properties show_icon_for_attributes="false" show_note_icons="false"/>
      <map_styles>
        <stylenode LOCALIZED_TEXT="styles.root_node">
          <stylenode LOCALIZED_TEXT="styles.predefined" POSITION="right">
            <stylenode LOCALIZED_TEXT="default" MAX_WIDTH="600" COLOR="#000000" STYLE="as_parent">
              <font NAME="Segoe UI" SIZE="12" BOLD="false" ITALIC="false"/>
            </stylenode>
            <stylenode LOCALIZED_TEXT="defaultstyle.details"/>
            <stylenode LOCALIZED_TEXT="defaultstyle.note"/>
            <stylenode LOCALIZED_TEXT="defaultstyle.floating">
              <edge STYLE="hide edge"/>
              <cloud COLOR="#0f0f0f" SHAPE="ROUND_RECT"/>
            </stylenode>
          </stylenode>
          <stylenode LOCALIZED_TEXT="styles.user-defined" POSITION="right">
            <stylenode LOCALIZED_TEXT="styles.topic" COLOR="#18898b" STYLE="fork">
              <font NAME="Liberation Sans" SIZE="12" BOLD="true"/>
            </stylenode>
            <stylenode LOCALIZED_TEXT="styles.subtopic" COLOR="#cc3300" STYLE="fork">
              <font NAME="Liberation Sans" SIZE="12" BOLD="true"/>
            </stylenode>
            <stylenode LOCALIZED_TEXT="styles.subsubtopic" COLOR="#669900">
              <font NAME="Liberation Sans" SIZE="12" BOLD="true"/>
            </stylenode>
            <stylenode LOCALIZED_TEXT="styles.important">
              <icon BUILTIN="yes"/>
            </stylenode>
          </stylenode>
        </stylenode>
      </map_styles>
    </hook>
    <node ID="ID_2612230002" CREATED="1798016844712" MODIFIED="1798016844712" TEXT="Budget">
      <node ID="ID_2612230003" CREATED="1798016844712" MODIFIED="1798016844712" TEXT="Outils &amp; machines">
        <arrowlink SHAPE="CUBIC_CURVE" COLOR="#000000" WIDTH="2" TRANSPARENCY="80" FONT_SIZE="9" FONT_FAMILY="SansSerif" STARTINCLINATION="131;0;" ENDINCLINATION="131;0;" STARTARROW="NONE" ENDARROW="DEFAULT" DESTINATION="ID_2612230006"/>
        <icon BUILTIN="yes"/>
      </node>
      <node ID="ID_2612230004" CREATED="1798016844712" MODIFIED="1798016844712" TEXT="Loyer" LINK="https://example.org/bail?a=1&amp;b=2"/>
      <richcontent TYPE="NOTE">
        <html>
          <head/>
          <body>
            <p>À valider avant le 12 mars.</p>
            <p>Voir la ligne « achats ».</p>
          </body>
        </html>
      </richcontent>
    </node>
    <node ID="ID_2612230005" CREATED="1798016844712" MODIFIED="1798016844712" TEXT="Équipe">
      <node ID="ID_2612230006" CREATED="1798016844712" MODIFIED="1798016844712" TEXT="Accueil"/>
    </node>
  </node>
</map>
